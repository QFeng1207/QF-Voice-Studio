using System;
using System.IO;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
partial class StudioWindow {
    double pixelRatio=1;
    int Pixel(int css){return (int)Math.Round(css*pixelRatio);}
    void SetViewport(int w,int h){Size=new Size((int)(w*pixelRatio)+2*frameWidth,(int)(h*pixelRatio)+frameWidth);}
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int msg,IntPtr w,IntPtr l);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hwnd,IntPtr dc,uint flags);
    IntPtr At(int x,int y){
        var p=PointToScreen(new Point(x,y));return (IntPtr)((p.X&65535)|(p.Y<<16));
    }
    int Hit(int x,int y){return (int)SendMessage(Handle,WM_NCHITTEST,IntPtr.Zero,At(x,y));}
    void WindowCapture(string label){
        using(var b=new Bitmap(Width,Height))
        using(var g=Graphics.FromImage(b)){
            IntPtr dc=g.GetHdc();
            try{PrintWindow(Handle,dc,2);}finally{g.ReleaseHdc(dc);}
            b.Save(Path.Combine(profile,label+".png"),System.Drawing.Imaging.ImageFormat.Png);
        }
    }
    delegate bool Child(IntPtr hwnd,IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr hwnd,Child f,IntPtr data);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr hwnd,out Rectangle edges);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr hwnd,int msg,IntPtr w,IntPtr l,uint flags,uint timeout,out IntPtr result);
    void Verify(string label,bool ok){
        if(!ok)throw new Exception(label);
        Note("PASS "+label);
    }
    async Task CheckCaption(){
        var original=Bounds;
        var work=Screen.FromHandle(Handle).WorkingArea;
        Note("Native window "+Bounds+" client "+view.Size+" screen work area "+work);
        Verify("no separate caption and usable top resize handles",PointToScreen(Point.Empty).Y==Top&&Hit(1,1)==13&&Hit(400,1)==12&&Hit(ClientSize.Width-2,1)==14&&Hit(-3,100)==10);
        await Check("only header space and branding are draggable","getComputedStyle($('header')).webkitAppRegion==='drag'&&getComputedStyle($('#brand')).webkitAppRegion==='drag'&&[$('#collapse'),...$$('header button')].every(b=>getComputedStyle(b).webkitAppRegion==='no-drag')");
        WindowCapture("native");
        var b=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var mbox=$('#maximize').getBoundingClientRect();[mbox.x+mbox.width/2,mbox.y+mbox.height/2].map(Math.round)"));
        Verify("Windows maximize hit area",Hit(Pixel(b[0]),Pixel(b[1]))==9&&Hit(Pixel(b[0]-38),Pixel(b[1]))==1&&Hit(Pixel(b[0]+38),Pixel(b[1]))==1);
        var p=PointToScreen(new Point(470,39));
        IntPtr drag=IntPtr.Zero;
        EnumChildWindows(Handle,delegate(IntPtr child,IntPtr ignored){
            Rectangle rc;
            IntPtr r;
            if(GetWindowRect(child,out rc)&&Rectangle.FromLTRB(rc.X,rc.Y,rc.Width,rc.Height).Contains(p)){
                SendMessageTimeout(child,WM_NCHITTEST,IntPtr.Zero,At(470,39),2,200,out r);
                if((int)r==2)drag=child;
            }
            return true;
        },IntPtr.Zero);
        Verify("WebView exposes a native caption region",drag!=IntPtr.Zero);
        PostMessage(drag,0xA3,(IntPtr)2,At(470,39));await Task.Delay(620);
        Verify("double click maximizes to taskbar work area",WindowState==FormWindowState.Maximized&&RectangleToScreen(view.Bounds)==work);
        await Check("restore icon and label","$('#maximize').title==='还原'&&$('#maximize').getAttribute('aria-label')==='还原'");
        await view.ExecuteScriptAsync("$('#maximize').click()");await Task.Delay(570);
        Note("Restored window "+Bounds);
        Verify("restore returns to original bounds",WindowState==FormWindowState.Normal&&Bounds==original);
        await Mouse("mouseMoved",b[0],b[1]);await Mouse("mousePressed",b[0],b[1]);await Mouse("mouseReleased",b[0],b[1]);await Task.Delay(590);
        Verify("maximize control",WindowState==FormWindowState.Maximized);
        await view.ExecuteScriptAsync("$('#maximize').click()");await Task.Delay(560);
        Verify("repeated restore has no size drift",WindowState==FormWindowState.Normal&&Bounds==original);
        await view.ExecuteScriptAsync("$('#minimize').click()");await Task.Delay(500);
        Verify("minimize control",WindowState==FormWindowState.Minimized);
        PostMessage(Handle,WM_SYSCOMMAND,(IntPtr)SC_RESTORE,IntPtr.Zero);await Task.Delay(570);
        Verify("restore from taskbar keeps size",WindowState==FormWindowState.Normal&&Bounds==original);
        await Mouse("mouseMoved",b[0]+38,b[1]);await Task.Delay(265);
        await Check("close hover","$('#close').matches(':hover')&&getComputedStyle($('#close')).backgroundColor==='rgb(229, 68, 91)'");
        await Snapshot("caption-hover");
        await Mouse("mouseMoved",20,15);await Task.Delay(245);
    }
    async Task CheckClose(){
        // Exercise the normal close route only in the isolated test profile.
        await view.ExecuteScriptAsync("working=true;C.opts.closeMode='ask';S.transfer.busy=true;nav('clone');doc.text='窗口关闭检查';change()");
        test=false;
        try{
            await view.ExecuteScriptAsync("$('#close').click()");
            for(int i=0;i<30&&await view.ExecuteScriptAsync("$('dialog').open")!="true";i++)await Task.Delay(100);
            await Check("close saves dirty project before prompting","!dirty&&$('dialog').open&&$('dialog').innerText.includes('仍有任务在运行')");
            await view.ExecuteScriptAsync("finish('')");
            await Task.Delay(150);
            await Check("cancel close leaves editor open","!$('dialog').open&&$('#script')&&doc.text==='窗口关闭检查'");
        }finally{test=true;}
    }
    void Note(string line){ File.AppendAllText(Path.Combine(profile,"motion.log"),line+"\n"); }
    async Task Check(string label,string expression){
        var result=await view.ExecuteScriptAsync("Boolean("+expression+")");
        if(result!="true")throw new Exception(label+" "+result);
        Note("PASS "+label);
    }
    async Task Mouse(string type,int x,int y){
        bool down=type=="mousePressed";
        await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",json.Serialize(new{type,x,y,button=type=="mouseMoved"?"none":"left",buttons=down?1:0,clickCount=type=="mouseMoved"?0:1}));
    }
    async Task Snapshot(string name){
        using(var f=File.Create(Path.Combine(profile,name+".png")))await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
    }
    async Task MotionCheck(){
        File.WriteAllText(Path.Combine(profile,"motion.log"),"");
        try {
            await Task.Delay(800);
            pixelRatio=json.Deserialize<double>(await view.ExecuteScriptAsync("devicePixelRatio"));
            int scale;
            if(int.TryParse(Environment.GetEnvironmentVariable("QF_CHECK_SCALE"),out scale)){
                view.ZoomFactor=scale/100.0/pixelRatio;await Task.Delay(400);
                pixelRatio=json.Deserialize<double>(await view.ExecuteScriptAsync("devicePixelRatio"));
            }
            var work=Screen.FromHandle(Handle).WorkingArea;
            SetViewport(1430,900);
            Location=new Point(work.Left+Math.Max(0,(work.Width-Width)/2),work.Top+Math.Max(0,(work.Height-Height)/2));
            await view.ExecuteScriptAsync("if($('dialog').open)finish('');nav('home');");
            await Task.Delay(500);
            Note(await view.ExecuteScriptAsync("[innerWidth,innerHeight,devicePixelRatio,canTilt.matches,window.faults]"));
            await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Emulation.setEmulatedMedia","{\"features\":[{\"name\":\"prefers-reduced-motion\",\"value\":\"no-preference\"}]}");
            Verify("integrated caption enabled",integrated);
            await CheckCaption();
            await Check("home cards share a glass surface","$('.hero.glass')&&$$('.dashboard>.glass').length===2&&$$('.tile>.glass').length===4");
            await Snapshot("rest");
            await Check("voice and image entries and no voice tabs on home","$('#voiceTabs').hidden&&$$('nav button').map(b=>b.dataset.v).join()==='home,sound,image,queue,api,engine,settings'&&$('nav [data-v=sound]').textContent==='声音克隆'&&$('nav [data-v=image]').textContent==='图片生成'");
            var lens=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var link=$('nav [data-v=sound]'),lb=link.getBoundingClientRect(),lens=()=>getComputedStyle(link,'::before');[lb.x,lb.y,lb.width,lb.height].map(Math.round)"));
            int lx=lens[0]+8,ly=lens[1]+8,rx=lens[0]+lens[2]-8,ry=lens[1]+lens[3]-8;
            await Mouse("mouseMoved",lx,ly);await Task.Delay(430);
            await Check("glass glint follows upper left","hoverCard===link&&parseFloat(lens().getPropertyValue('--shine-x'))<12&&parseFloat(lens().getPropertyValue('--shine-y'))<27&&lens().backdropFilter!=='none'");
            await Mouse("mouseMoved",rx,ry);await Task.Delay(270);
            await Check("light crosses, labels stay fixed","parseFloat(lens().getPropertyValue('--shine-x'))>88&&parseFloat(lens().getPropertyValue('--shine-y'))>72&&lens().transform.startsWith('matrix3d')&&link.getBoundingClientRect().left===lb.left");
            await Snapshot("glass");
            await Mouse("mousePressed",rx,ry);await Task.Delay(130);
            await Check("glass compresses without moving the target","parseFloat(lens().scale)<1&&link.getBoundingClientRect().width===lb.width");
            await Mouse("mouseReleased",rx,ry);await Task.Delay(60);
            await Check("edge click selects one page with a refracting lens","page==='clone'&&$$('nav [aria-current=page]').length===1&&$('nav .sel').getAnimations({subtree:true}).some(a=>a.animationName==='refract')");
            await Check("voice tabs keep the original order","!$('#voiceTabs').hidden&&$$('#voiceTabs button').map(b=>b.textContent).join()==='克隆配音,音色管理,音色社区,声音设计,多角色配音,SRT 字幕配音'&&$('#tab-clone').tabIndex===0");
            await Task.Delay(450);
            await Snapshot("voice-clone");
            await view.ExecuteScriptAsync("$('#tab-multi').click();$('#tab-multi').focus();$('#tab-multi').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))");
            await Check("keyboard changes only the voice panel","page==='srt'&&document.activeElement===$('#tab-srt')&&$('#voicePanel').getAttribute('aria-labelledby')==='tab-srt'&&$$('#voiceTabs [aria-selected=true]').length===1&&$('nav .sel')===link&&!link.getAnimations({subtree:true}).some(a=>a.animationName==='glide')");
            await view.ExecuteScriptAsync("nav('home');link.click()");
            await Check("parent resumes last voice page","page==='srt'&&$('#tab-srt').tabIndex===0&&$('#pageName').textContent==='声音克隆'");
            await Task.Delay(420);
            await Snapshot("voice-srt");
            await view.ExecuteScriptAsync("nav('home');$('#collapse').click()");
            await Task.Delay(250);
            var compact=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var ob=$('nav [data-v=sound]').getBoundingClientRect();[ob.x+ob.width/2,ob.y+ob.height/2].map(Math.round)"));
            await Mouse("mouseMoved",compact[0],compact[1]);await Task.Delay(315);
            Note(await view.ExecuteScriptAsync("[document.body.className,hoverCard?.dataset.v,$('aside').scrollWidth,$('aside').clientWidth]"));
            await Check("compact glass rail","document.body.classList.contains('compact')&&hoverCard?.closest('nav')&&getComputedStyle($('nav .sel'),'::after').display==='none'&&$('aside').scrollWidth<=$('aside').clientWidth");
            await Snapshot("compact");
            await Mouse("mouseMoved",20,15);await Task.Delay(330);
            await Check("pointer leave clears lighting","!hoverCard&&!$('aside [style*=light-x]')");
            await view.ExecuteScriptAsync("$('#collapse').click()");
            await Task.Delay(120);
            var pos=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var tile=$('.tile'),face=tile.firstElementChild,b=tile.getBoundingClientRect();[b.x,b.y,b.width,b.height].map(Math.round)"));
            int x=pos[0]+20,y=pos[1]+20,right=pos[0]+pos[2]-20,bottom=pos[1]+pos[3]-20;
            await Mouse("mouseMoved",x,y);await Task.Delay(400);
            Note(await view.ExecuteScriptAsync("[canTilt.matches,tile.matches(':hover'),tile.style.cssText,getComputedStyle(face).transform]"));
            await Check("first corner tilt","tile.matches(':hover')&&parseFloat(tile.style.getPropertyValue('--pitch'))>0&&parseFloat(tile.style.getPropertyValue('--yaw'))<0&&getComputedStyle(face).transform.startsWith('matrix3d')");
            await Mouse("mouseMoved",right,bottom);await Task.Delay(270);
            await Check("opposite corner and fixed hit box","parseFloat(tile.style.getPropertyValue('--yaw'))>0&&parseFloat(tile.style.getPropertyValue('--pitch'))<0&&tile.getBoundingClientRect().top===b.top&&tile.getBoundingClientRect().left===b.left");
            await Check("right corner reflects on the tilted face","parseFloat(getComputedStyle(face,'::before').getPropertyValue('--shine-x'))>85&&getComputedStyle(face,'::after').opacity==='1'");
            await Snapshot("hover");
            await Mouse("mouseMoved",20,15);await Task.Delay(530);
            await Check("settled on leave","!hoverCard&&getComputedStyle(face).transform==='none'&&face.getAnimations().length===0");
            await Mouse("mouseMoved",x,y);await Mouse("mousePressed",x,y);await Task.Delay(120);
            await Check("pressed card","parseFloat(getComputedStyle(face).scale)<1");
            await Mouse("mouseReleased",x,y);await Task.Delay(55);
            await Check("click navigates and animates","page==='clone'&&$('main>.enter')?.getAnimations().length>0");
            await Check("navigation indicator","$('nav .sel').getAnimations({subtree:true}).some(a=>a.animationName==='glide')&&parseFloat($('nav .sel').style.getPropertyValue('--from-y'))<0");
            await view.ExecuteScriptAsync("act.switch('basic')");
            await Task.Delay(65);
            await Check("mode change","doc.mode==='basic'&&$('.tabs .sel').getAnimations({subtree:true}).some(a=>a.animationName==='glide')");
            await Task.Delay(355);
            await Snapshot("mode");
            var panel=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var panel=$('.editor .glass'),pb=panel.getBoundingClientRect(),model=$('[data-param=model]'),mb=model.getBoundingClientRect();[pb.right-12,pb.top+96].map(Math.round)"));
            await Mouse("mouseMoved",panel[0],panel[1]);await Task.Delay(345);
            await Check("panel rim follows the cursor behind anchored controls","hoverCard===panel&&parseFloat(getComputedStyle(panel,'::after').getPropertyValue('--shine-x'))>90&&getComputedStyle(panel,'::after').pointerEvents==='none'&&model.getBoundingClientRect().left===mb.left&&document.elementFromPoint(mb.left+10,mb.top+15)===model");
            await Snapshot("panel");
            var field=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var scriptField=$('#script'),editorGlass=scriptField.closest('.glass'),sb=scriptField.getBoundingClientRect();[sb.left+25,sb.top+26,sb.right-9,sb.bottom-28].map(Math.round)"));
            await Mouse("mouseMoved",field[0],field[1]);await Mouse("mousePressed",field[0],field[1]);await Mouse("mouseReleased",field[0],field[1]);
            await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.insertText",json.Serialize(new{text="早安，今天也是晴天。"}));
            await Mouse("mouseMoved",field[2],field[3]);await Task.Delay(340);
            await Check("right panel keeps text and cursor anchored","hoverCard===editorGlass&&document.activeElement===scriptField&&doc.text==='早安，今天也是晴天。'&&scriptField.selectionStart===doc.text.length&&scriptField.getBoundingClientRect().left===sb.left&&getComputedStyle(editorGlass).transform==='none'&&parseFloat(getComputedStyle(editorGlass,'::after').getPropertyValue('--shine-x'))>90");
            await Check("reflection over textarea cannot intercept input","surfaceLight.parentNode===editorGlass&&getComputedStyle(surfaceLight).pointerEvents==='none'&&document.elementFromPoint(pointerX,pointerY)===scriptField");
            await Snapshot("tracking");
            await view.ExecuteScriptAsync("var oldLightY=parseFloat(surfaceLight.style.getPropertyValue('--py'));$('.container').style.marginBottom='400px';$('main').scrollTop=65");
            await Task.Delay(230);
            Note(await view.ExecuteScriptAsync("[oldLightY,surfaceLight.style.getPropertyValue('--py'),$('main').scrollTop,pointerX,pointerY,hoverCard?.className]"));
            await Check("stationary pointer tracks a scrolling panel","$('main').scrollTop>0&&Math.abs(parseFloat(surfaceLight.style.getPropertyValue('--py'))-oldLightY-$('main').scrollTop)<2");
            await view.ExecuteScriptAsync("$('main').scrollTop=0;draw()");
            await Task.Delay(230);
            await Check("stationary pointer follows redraw","!editorGlass.isConnected&&surfaceLight.parentNode===$('#script').closest('.glass')&&$$('.surface-light').length===1");
            await Mouse("mouseMoved",20,15);await Task.Delay(180);
            await Check("leaving form removes reflection","!surfaceLight.isConnected&&!hoverCard");
            string sample=Path.GetFullPath(Path.Combine(Home,"../../checks/verified/QF-Voice-Studio试听.wav"));
            await view.ExecuteScriptAsync("doc.result="+json.Serialize(sample)+";draw();var audioCheck=$('#preview');audioCheck.muted=true");
            for(int i=0;i<40&&await view.ExecuteScriptAsync("!!(audioCheck.duration>0&&$('#peaks i'))")!="true";i++)await Task.Delay(125);
            await Check("WAV and waveform load in the independent player","audioCheck.duration>0&&$('#peaks i')&&audioCheck.closest('#dock')&&!$('#dock').hidden&&$('#seek').max>0");
            var peaks=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var waveBox=$('#peaks').getBoundingClientRect();[waveBox.x+waveBox.width*.44,waveBox.y+waveBox.height/2].map(Math.round)"));
            await Mouse("mouseMoved",peaks[0],peaks[1]);await Mouse("mousePressed",peaks[0],peaks[1]);await Mouse("mouseReleased",peaks[0],peaks[1]);
            for(int i=0;i<50&&await view.ExecuteScriptAsync("!audioCheck.paused&&audioCheck.currentTime>audioCheck.duration*.46")!="true";i++)await Task.Delay(80);
            Note(await view.ExecuteScriptAsync("({duration:audioCheck.duration,seekable:audioCheck.seekable.length?audioCheck.seekable.end(0):0,timeAfterSeek:audioCheck.currentTime,paused:audioCheck.paused,muted:audioCheck.muted,ready:audioCheck.readyState})"));
            await Check("waveform seek and muted playback","audioCheck.muted&&!audioCheck.paused&&audioCheck.currentTime>audioCheck.duration*.44&&audioCheck.currentTime<audioCheck.duration*.75");
            await view.ExecuteScriptAsync("audioCheck.pause()");
            await Snapshot("workspace");
            int earlier=peaks[0]-(int)(json.Deserialize<double>(await view.ExecuteScriptAsync("waveBox.width"))*.24);
            await Mouse("mouseMoved",earlier,peaks[1]);await Mouse("mousePressed",earlier,peaks[1]);await Mouse("mouseReleased",earlier,peaks[1]);await Task.Delay(280);
            await Check("waveform seeks backwards","audioCheck.currentTime>audioCheck.duration*.13&&audioCheck.currentTime<audioCheck.duration*.4&&!audioCheck.paused");
            await view.ExecuteScriptAsync("audioCheck.pause()");
            await view.ExecuteScriptAsync("delete doc.result;doc.text='';dirty=false;draw()");
            await Check("no replay on ordinary redraw","!$('main>.enter')");
            await view.ExecuteScriptAsync("var openedWithMotion=false;$('dialog').addEventListener('animationstart',e=>{if(e.animationName==='pop')openedWithMotion=true})");
            var pt=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var action=$('button[data-do=new]'),bb=action.getBoundingClientRect();[bb.x+bb.width/2,bb.y+bb.height/2].map(Math.round)"));
            await Mouse("mouseMoved",pt[0],pt[1]);await Mouse("mousePressed",pt[0],pt[1]);await Task.Delay(120);
            await Check("button compression","parseFloat(getComputedStyle(action).scale)<1");
            await Mouse("mouseReleased",pt[0],pt[1]);await Task.Delay(65);
            await Check("button rebound","action.getAnimations().some(a=>a.transitionProperty==='scale')");
            await Check("dialog entrance","$('dialog').open&&(openedWithMotion||$('dialog').getAnimations().some(a=>a.animationName==='pop'))");
            await view.ExecuteScriptAsync("finish(''); C.lib={groups:['未分组'],samples:[],roles:[{id:'test',name:'旁白',group:'未分组'}]};nav('voices')");
            await Task.Delay(420);
            var role=json.Deserialize<int[]>(await view.ExecuteScriptAsync("var rb=$('.person').getBoundingClientRect();[rb.left+18,rb.top+20].map(Math.round)"));
            await Mouse("mouseMoved",role[0],role[1]);await Task.Delay(300);
            await Check("draggable role tilts","hoverCard===$('.person')&&hoverCard.draggable");
            await Snapshot("role");
            await view.ExecuteScriptAsync("hoverCard.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:new DataTransfer()}))");
            await Check("role drag clears tilt","!hoverCard&&!$('.person').style.getPropertyValue('--pitch')");
            await view.ExecuteScriptAsync("act.voiceLayout()");
            await Mouse("mouseMoved",role[0]+12,role[1]);await Task.Delay(90);
            await Check("stable list","!hoverCard&&getComputedStyle($('.person .card-face')).transform==='none'");
            await Check("role details with stable list layout","$$('.roles>.glass').length===2&&$('.person .card-face.glass')");
            await view.ExecuteScriptAsync("nav('srt');doc.cards=true;doc.rows=[{start:1,end:3,text:'第一句'},{start:2,end:4,text:'第二句'}];draw()");
            await Task.Delay(320);
            await Check("visible SRT conflicts on a glass panel","$$('.editor .glass .clip.conflict').length===2&&getComputedStyle($('.clip')).borderColor==='rgb(247, 138, 158)'&&$('.overlap').textContent.length>0");
            await Snapshot("overlap");
            await view.ExecuteScriptAsync("nav('queue')");
            await Check("queue and history panels","$('#running').closest('.glass')&&$('#history').closest('.glass')");
            await view.ExecuteScriptAsync("nav('settings')");
            await Check("settings glass surfaces","$$('.pref-nav button').length===5&&$$('#pref-general .box.glass').length===3&&!$('.box:not(.glass)')");
            await Task.Delay(380);
            await Snapshot("settings");
            await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Emulation.setEmulatedMedia","{\"features\":[{\"name\":\"prefers-reduced-motion\",\"value\":\"reduce\"}]}");
            await view.ExecuteScriptAsync("nav('home')");
            await Mouse("mouseMoved",x,y);await Task.Delay(100);
            await Check("reduced motion","!canTilt.matches&&!hoverCard&&getComputedStyle($('.tile .card-face')).transform==='none'&&!document.getAnimations().length");
            await Mouse("mouseMoved",rx,ry);await Task.Delay(95);
            await Check("stationary glass under reduced motion","!hoverCard&&getComputedStyle($('nav [data-v=sound]'),'::before').transform==='none'&&!document.getAnimations().length");
            SetViewport(1170,655);await Task.Delay(300);
            // A fractional WebView zoom can round the CSS viewport up by one pixel.
            if(await view.ExecuteScriptAsync("innerHeight>655")=="true"){Height-=Pixel(2);await Task.Delay(250);}
            Note(await view.ExecuteScriptAsync("[innerWidth,innerHeight,devicePixelRatio,$('aside').scrollHeight,$('aside').clientHeight,$('#bottom button:last-child').getBoundingClientRect().bottom]"));
            await Snapshot("short");
            await Check("short window fits all navigation","innerHeight<=655&&$('aside').scrollHeight<=$('aside').clientHeight&&$('#bottom button:last-child').getBoundingClientRect().bottom<=innerHeight");
            await Check("short window controls fit","$('#head').getBoundingClientRect().right<$('#caption').getBoundingClientRect().left&&$('#close').getBoundingClientRect().right<=innerWidth");
            SetViewport(980,640);await Task.Delay(300);
            await Check("narrow window uses icon navigation","innerWidth<=1060&&$('aside').offsetWidth<=74&&$('aside').scrollHeight<=$('aside').clientHeight&&$('aside').scrollWidth<=$('aside').clientWidth");
            await view.ExecuteScriptAsync("nav('clone');$('#tab-design').click()");
            await Check("compact tabs fit without motion","$$('#voiceTabs button').every(b=>b.scrollWidth<=b.clientWidth+1)&&!$('#voiceTabs').getAnimations({subtree:true}).length&&!$('#voicePanel').getAnimations().length");
            await Snapshot("voice-narrow");
            await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Emulation.setEmulatedMedia","{\"features\":[{\"name\":\"forced-colors\",\"value\":\"active\"}]}");
            await Task.Delay(150);
            await Check("high contrast marks selection without glass","matchMedia('(forced-colors:active)').matches&&getComputedStyle($('nav .sel'),'::before').display==='none'&&getComputedStyle($('nav .sel')).borderStyle==='solid'");
            await Check("high contrast marks voice tab","getComputedStyle($('#tab-design')).borderStyle==='solid'&&getComputedStyle($('.voice-strip'),'::before').display==='none'");
            await CheckClose();
            await Check("narrow editor toolbar fits","$('#pageName').getBoundingClientRect().right<$('#head').getBoundingClientRect().left&&$('#head').getBoundingClientRect().right<$('#caption').getBoundingClientRect().left&&$('#close').getBoundingClientRect().right<=innerWidth");
            await Check("no JS failures","!window.faults.length");
            closing=true;Close();
        } catch(Exception ex){Note("FAIL "+ex.ToString());Fail(ex.Message);}
    }
}
