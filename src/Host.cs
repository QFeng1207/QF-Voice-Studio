using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;
using System.Reflection;
using System.Security.Cryptography;
using Microsoft.Win32;
[assembly: AssemblyTitle("QF Voice Studio")]
[assembly: AssemblyProduct("QF Voice Studio")]
[assembly: AssemblyCompany("QFeng1207")]

class StudioWindow:Form {
    [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr a,string n);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr h,int c,IntPtr m,uint l);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr h,IntPtr p);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr c);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd,IntPtr after,int x,int y,int w,int h,uint flags);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr hwnd,int msg,IntPtr wParam,IntPtr lParam);
    static readonly string Home=AppDomain.CurrentDomain.BaseDirectory;
    static string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"QF Voice Studio");
    static bool test=false,exercise=false,playback=false;
    const string RunKey=@"Software\Microsoft\Windows\CurrentVersion\Run";
    static string LoginCommand {get{return "\""+Application.ExecutablePath+"\"";}}
    const string Origin="https://app.qfstudio.local/";
    WebView2 view=new WebView2();
    WebView2 canvas;
    bool canvasLoading;
    string engineUrl="";
    bool integrated,zoomed;
    const int WM_NCCALCSIZE=0x83, WM_NCHITTEST=0x84, WM_SYSCOMMAND=0x112;
    const int SC_MINIMIZE=0xf020, SC_MAXIMIZE=0xf030, SC_RESTORE=0xf120, SC_CLOSE=0xf060;
    const int HTMAXBUTTON=9, HTTOP=12, HTTOPLEFT=13, HTTOPRIGHT=14;
    int frameWidth;
    Rectangle maxButton;
    bool syncingBounds;
    protected override void SetBoundsCore(int x,int y,int w,int h,BoundsSpecified specified){
        // On restore WinForms may add a standard frame using another monitor's DPI.
        if(syncingBounds && WindowState==FormWindowState.Normal && x==Left && y==Top
            && new Size(w,h)==SizeFromClientSize(ClientSize)){w=Width;h=Height;}
        base.SetBoundsCore(x,y,w,h,specified);
    }
    protected override void WndProc(ref Message m){
        // Keep the native sizing frame, system menu and taskbar-aware maximized bounds.
        if(integrated && m.Msg==WM_NCCALCSIZE){
            int left=Marshal.ReadInt32(m.LParam),top=Marshal.ReadInt32(m.LParam,4);
            base.WndProc(ref m);
            frameWidth=Math.Max(1,Marshal.ReadInt32(m.LParam)-left);
            bool maximized=IsZoomed(Handle);
            Marshal.WriteInt32(m.LParam,4,top+(maximized?frameWidth:0));
            m.Result=IntPtr.Zero;
            return;
        }
        if(integrated && m.Msg==0x47){ // WM_WINDOWPOSCHANGED
            syncingBounds=true;
            try{base.WndProc(ref m);}finally{syncingBounds=false;}
            return;
        }
        base.WndProc(ref m);
        if(integrated && m.Msg==WM_NCHITTEST){
            var p=PointToClient(new Point(unchecked((int)m.LParam.ToInt64())));
            if(!IsZoomed(Handle) && p.Y<frameWidth)
                m.Result=(IntPtr)(p.X<frameWidth?HTTOPLEFT:p.X>=ClientSize.Width-frameWidth?HTTOPRIGHT:HTTOP);
            else if(maxButton.Contains(p))m.Result=(IntPtr)HTMAXBUTTON; // Windows 11 Snap Layouts
        }
    }
    void SyncCaption(){
        zoomed=WindowState==FormWindowState.Maximized;
        view.CoreWebView2.PostWebMessageAsString(zoomed?"caption:max":"caption:normal");
    }
    void AttachCaption(){
        if(!integrated){
            integrated=true;
            // SWP_FRAMECHANGED without changing placement, focus or Z order.
            if(!SetWindowPos(Handle,IntPtr.Zero,0,0,0,0,0x37)){integrated=false;return;}
            if(test)Size=new Size(1430+2*frameWidth,900+frameWidth);
            Resize+=delegate{
                if(!closing && WindowState!=FormWindowState.Minimized && zoomed!=(WindowState==FormWindowState.Maximized))SyncCaption();
            };
        }
        SyncCaption();
    }
    async Task ShowEngine(Dictionary<string,object> args){
        var url=(string)args["url"];
        Uri address;
        if(!Uri.TryCreate(url,UriKind.Absolute,out address)||address.Scheme!="http"||address.Host!="127.0.0.1"||address.Port<1||address.AbsolutePath!="/")throw new Exception("无效的本机地址");
        if(canvasLoading)return;
        if(canvas==null){
            canvasLoading=true;
            canvas=new WebView2{Visible=false};
            Controls.Add(canvas);canvas.BringToFront();
            try{
                await canvas.EnsureCoreWebView2Async(view.CoreWebView2.Environment);
                var c=canvas.CoreWebView2;
                c.Settings.IsWebMessageEnabled=false;
                c.Settings.AreHostObjectsAllowed=false;
                c.Settings.IsStatusBarEnabled=false;
                c.NavigationStarting+=(s,e)=>{if(!e.Uri.StartsWith(engineUrl+"/",StringComparison.Ordinal))e.Cancel=true;};
                c.NewWindowRequested+=(s,e)=>e.Handled=true;
            }finally{canvasLoading=false;}
        }
        canvas.Bounds=new Rectangle(Convert.ToInt32(args["x"]),Convert.ToInt32(args["y"]),Convert.ToInt32(args["w"]),Convert.ToInt32(args["h"]));
        if(engineUrl!=url){engineUrl=url;canvas.CoreWebView2.Navigate(url+"/");}
        canvas.Show();canvas.BringToFront();
    }
    Process backend;
    IntPtr job;
    bool closing=false,ready=false;
    NotifyIcon tray;
    JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=67108864};
    Dictionary<string,string> media=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    [STAThread] static void Main(string[] args){
        try{SetProcessDpiAwarenessContext(new IntPtr(-4));}catch{}
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        test=Array.IndexOf(args,"--self-test")>=0;
        if(test)profile=Path.Combine(Home,"proof");
        exercise=test&&Array.IndexOf(args,"--exercise")>=0;
        playback=test&&Array.IndexOf(args,"--playback")>=0;
        Directory.CreateDirectory(profile);
        bool first;
        using(var mutex=new Mutex(true,"Local\\QFVoiceStudio_0_1"+(test?"_qa":""),out first)){
            if(!first){MessageBox.Show("QF Voice Studio 已经启动，请查看任务栏或托盘。");return;}
            Application.Run(new StudioWindow());
        }
    }
    StudioWindow(){
        Text="QF Voice Studio";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        Size=new Size(Math.Min(1510,Screen.PrimaryScreen.WorkingArea.Width),Math.Min(970,Screen.PrimaryScreen.WorkingArea.Height));
        MinimumSize=new Size(940,640);
        BackColor=Color.FromArgb(246,248,253);
        if(test){Opacity=0;ShowInTaskbar=false;ClientSize=new Size(1430,900);}
        view.Dock=DockStyle.Fill;
        Controls.Add(view);
        tray=new NotifyIcon{Icon=Icon,Text=Text};
        tray.DoubleClick+=(s,e)=>Restore();
        tray.ContextMenuStrip=new ContextMenuStrip();
        tray.ContextMenuStrip.Items.Add("打开工作室",null,(s,e)=>Restore());
        tray.ContextMenuStrip.Items.Add("退出",null,(s,e)=>{Restore();view.CoreWebView2.PostWebMessageAsString("quit");});
        Shown+=async(s,e)=>{try{await Init();}catch(Exception ex){Fail(ex.Message);}};
        FormClosing+=(s,e)=>{
            if(!closing && ready && !test && e.CloseReason==CloseReason.UserClosing){
                e.Cancel=true;
                view.CoreWebView2.PostWebMessageAsString("close");
            }
        };
        FormClosed+=(s,e)=>{
            closing=true;
            tray.Dispose();
            if(backend!=null && !backend.HasExited){
                try{backend.StandardInput.Close();if(!backend.WaitForExit(3200))backend.Kill();}catch{}
            }
            if(job!=IntPtr.Zero)CloseHandle(job);
        };
    }
    void Restore(){Show();WindowState=FormWindowState.Normal;Activate();tray.Visible=false;}
    void Fail(string text){
        File.AppendAllText(Path.Combine(profile,"host.log"),DateTime.Now+" "+text+"\r\n");
        if(!test)MessageBox.Show("启动失败，请查看运行日志。\n"+text,Text);
        closing=true;Environment.ExitCode=1;Close();
    }
    void Receive(string line){
        if(closing)return;
        var reply=json.Deserialize<Dictionary<string,object>>(line);
        if(!reply.ContainsKey("installer")){
            view.CoreWebView2.PostWebMessageAsJson(line);
            return;
        }
        try{
            if(test)throw new Exception("自检模式不允许安装更新");
            var update=(Dictionary<string,object>)reply["installer"];
            string path=(string)update["path"],version=(string)update["version"];
            if(!System.Text.RegularExpressions.Regex.IsMatch(version,@"^[0-9]+\.[0-9]+\.[0-9]+$")||
               new Version(version)<=new Version(Assembly.GetExecutingAssembly().GetName().Version.ToString(3))||
               Path.GetFileName(path)!="QF-Voice-Studio-"+version+"-Lite-x64.exe")
                throw new Exception("无效的更新包版本");
            // Keep the verified file locked until Windows has opened the image.
            using(var file=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))
            using(var hash=SHA256.Create()){
                if(BitConverter.ToString(hash.ComputeHash(file)).Replace("-","").ToLowerInvariant()!=(string)update["sha"])
                    throw new Exception("更新包发生变化，请重新下载");
                string args=File.Exists(Path.Combine(Home,"qf-install.json"))?
                    "--update "+Process.GetCurrentProcess().Id+" \""+Home.TrimEnd('\\')+"\"":"";
                Process.Start(new ProcessStartInfo(path,args){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(path)});
            }
            closing=true;
            Close();
        }catch(Exception ex){
            view.CoreWebView2.PostWebMessageAsJson(json.Serialize(new {id=reply["id"],error=ex.Message}));
        }
    }
    async Task Init(){
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(profile,"WebView"));
        await view.EnsureCoreWebView2Async(env);
        var web=view.CoreWebView2;
        bool draggable=false;
        try{web.Settings.IsNonClientRegionSupportEnabled=true;draggable=true;}
        catch(NotImplementedException){} // Older runtimes keep the Windows caption.
        catch(COMException){}
        web.Settings.AreDevToolsEnabled=false;
        web.AddWebResourceRequestedFilter("https://media.qfmedia.local/*",CoreWebView2WebResourceContext.All);
        web.WebResourceRequested+=(s,e)=>{
            string local;
            if(!media.TryGetValue(e.Request.Uri,out local)||!File.Exists(local)){
                e.Response=env.CreateWebResourceResponse(null,404,"Missing","");
                return;
            }
            var types=new Dictionary<string,string>{{".wav","audio/wav"},{".mp3","audio/mpeg"},{".flac","audio/flac"},{".m4a","audio/mp4"},{".ogg","audio/ogg"},{".aac","audio/aac"},{".opus","audio/ogg"},{".png","image/png"},{".jpg","image/jpeg"},{".jpeg","image/jpeg"},{".webp","image/webp"}};
            string mime;
            if(!types.TryGetValue(Path.GetExtension(local).ToLowerInvariant(),out mime)){
                e.Response=env.CreateWebResourceResponse(null,415,"Unsupported","");
                return;
            }
            try{
                var stream=new FileStream(local,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
                long size=stream.Length;
                string headers="Content-Type: "+mime+"\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff";
                // WebView2 seeks local audio with open-ended byte ranges, including bytes=0-.
                if(mime.StartsWith("audio/")){
                    headers+="\r\nAccept-Ranges: bytes";
                    var request=e.Request.Headers;
                    var range=request.Contains("Range")?request.GetHeader("Range"):"";
                    var match=System.Text.RegularExpressions.Regex.Match(range,@"^bytes=([0-9]+)-$");
                    long start;
                    if(match.Success&&long.TryParse(match.Groups[1].Value,out start)){
                        if(start>=size){
                            stream.Dispose();
                            e.Response=env.CreateWebResourceResponse(null,416,"Range Not Satisfiable","Content-Range: bytes */"+size);
                            return;
                        }
                        stream.Position=start;
                        headers+="\r\nContent-Range: bytes "+start+"-"+(size-1)+"/"+size;
                        e.Response=env.CreateWebResourceResponse(stream,206,"Partial Content",headers+"\r\nContent-Length: "+(size-start));
                        return;
                    }
                }
                e.Response=env.CreateWebResourceResponse(stream,200,"OK",headers+"\r\nContent-Length: "+size);
            }catch(IOException){e.Response=env.CreateWebResourceResponse(null,404,"Missing","");}
        };
        web.Settings.AreDefaultContextMenusEnabled=false;
        web.Settings.IsStatusBarEnabled=false;
        web.Settings.IsZoomControlEnabled=true;
        web.SetVirtualHostNameToFolderMapping("app.qfstudio.local",Path.Combine(Home,"ui"),CoreWebView2HostResourceAccessKind.Deny);
        web.NavigationStarting+=(s,e)=>{if(!e.Uri.StartsWith(Origin,StringComparison.Ordinal))e.Cancel=true;};
        web.NewWindowRequested+=(s,e)=>{e.Handled=true;if(e.Uri.StartsWith("https://huggingface.co/")||e.Uri.StartsWith("https://github.com/"))Process.Start(e.Uri);};
        web.WebMessageReceived+=async(s,e)=>{
            if(!e.Source.StartsWith(Origin,StringComparison.Ordinal))return;
            Dictionary<string,object> msg=null;
            try{
                var line=e.WebMessageAsJson;
                msg=json.Deserialize<Dictionary<string,object>>(line);
                var cmd=(string)msg["cmd"];
                if(!cmd.StartsWith("@")){
                    byte[] bytes=Encoding.UTF8.GetBytes(line+"\n");
                    backend.StandardInput.BaseStream.Write(bytes,0,bytes.Length);
                    backend.StandardInput.BaseStream.Flush();
                    return;
                }
                var args=(Dictionary<string,object>)msg["args"];
                object result=null;
                string path=args.ContainsKey("path")?(string)args["path"]:"";
                if(cmd=="@folder"){
                    using(var dlg=new FolderBrowserDialog{Description="选择文件夹",SelectedPath=path,ShowNewFolderButton=true})
                        result=dlg.ShowDialog(this)==DialogResult.OK?dlg.SelectedPath:"";
                }else if(cmd=="@pick"||cmd=="@save"){
                    using(FileDialog dlg=cmd=="@pick"?(FileDialog)new OpenFileDialog():new SaveFileDialog()){
                        dlg.Filter=(string)args["filter"];
                        dlg.FileName=path;dlg.RestoreDirectory=true;
                        result=dlg.ShowDialog(this)==DialogResult.OK?dlg.FileName:"";
                    }
                }else if(cmd=="@plugin"){
                    result=Path.Combine(Home,"astrbot_plugin_qf_voice.zip");
                }else if(cmd=="@login"){
                    if(test){result=false;}
                    else if(args.ContainsKey("enabled")){
                        using(var key=Registry.CurrentUser.CreateSubKey(RunKey)){
                            if((bool)args["enabled"])key.SetValue("QFVoiceStudio",LoginCommand);
                            else if((string)key.GetValue("QFVoiceStudio")==LoginCommand)key.DeleteValue("QFVoiceStudio",false);
                        }
                    }else{
                        using(var key=Registry.CurrentUser.OpenSubKey(RunKey))
                            result=key!=null&&(string)key.GetValue("QFVoiceStudio")==LoginCommand;
                    }
                }else if(cmd=="@reveal"){
                    if(Directory.Exists(path))Process.Start("explorer.exe","\""+Path.GetFullPath(path)+"\"");
                    else if(File.Exists(path))Process.Start("explorer.exe","/select,\""+Path.GetFullPath(path)+"\"");
                    else throw new Exception("文件或目录不存在");
                }else if(cmd=="@media"){
                    if(!File.Exists(path))throw new Exception("素材已移动，请重新关联");
                    string url="https://media.qfmedia.local/"+Guid.NewGuid().ToString("N")+Path.GetExtension(path);
                    media[url]=Path.GetFullPath(path);
                    result=url;
                }else if(cmd=="@canvas"){await ShowEngine(args);}
                else if(cmd=="@hideCanvas"){if(canvas!=null)canvas.Hide();}
                else if(cmd=="@tray"){tray.Visible=true;Hide();}
                else if(cmd=="@exit"){closing=true;Close();return;}
                else if(cmd=="@captionBounds" && integrated){
                    maxButton=new Rectangle((int)args["x"],(int)args["y"],(int)args["w"],(int)args["h"]);
                }
                else if(cmd=="@window" && integrated){
                    string op=(string)args["op"];
                    int action=op=="minimize"?SC_MINIMIZE:op=="maximize"?(IsZoomed(Handle)?SC_RESTORE:SC_MAXIMIZE):op=="close"?SC_CLOSE:0;
                    if(action!=0)PostMessage(Handle,WM_SYSCOMMAND,(IntPtr)action,IntPtr.Zero);
                }
                else if(cmd=="@ready"){
                    ready=true;
                    if(draggable && args.ContainsKey("caption") && (bool)args["caption"])AttachCaption();
                    File.WriteAllText(Path.Combine(profile,"last-started.txt"),Application.ProductVersion);
                    if(test)await Proof();
                }
                web.PostWebMessageAsJson(json.Serialize(new {id=msg["id"],data=result}));
            }catch(Exception ex){
                if(msg!=null && !closing)web.PostWebMessageAsJson(json.Serialize(new {id=msg["id"],error=ex.Message}));
            }
        };
        var info=new ProcessStartInfo(Path.Combine(Home,"py","python.exe"),"-u -B studio.py \""+Path.Combine(profile,"settings.json")+"\""+(test?"":" --updates"));
        info.UseShellExecute=false;info.CreateNoWindow=true;info.WorkingDirectory=Home;
        info.RedirectStandardInput=info.RedirectStandardOutput=info.RedirectStandardError=true;
        info.StandardOutputEncoding=info.StandardErrorEncoding=new UTF8Encoding(false);
        info.EnvironmentVariables["PYTHONUTF8"]="1";
        // Keep the desktop worker's BLAS footprint small. Model inference runs in its own process.
        info.EnvironmentVariables["OPENBLAS_NUM_THREADS"]="1";
        // The pipe has no server port. Use UTF-8 in both directions.
        
        backend=new Process{StartInfo=info};
        backend.OutputDataReceived+=(s,e)=>{if(!closing && e.Data!=null)BeginInvoke(new Action(()=>Receive(e.Data)));};
        backend.ErrorDataReceived+=(s,e)=>{if(e.Data!=null)File.AppendAllText(Path.Combine(profile,"python.log"),e.Data+"\r\n");};
        backend.Start();
        job=CreateJobObject(IntPtr.Zero,null);
        var block=Marshal.AllocHGlobal(144);
        Marshal.Copy(new byte[144],0,block,144);
        Marshal.WriteInt32(block,16,8192);
        if(!SetInformationJobObject(job,9,block,144) || !AssignProcessToJobObject(job,backend.Handle))throw new Exception("无法设置引擎退出保护");
        Marshal.FreeHGlobal(block);
        backend.Exited+=(s,e)=>{if(!closing)BeginInvoke(new Action(()=>{if(!closing)Fail("工作进程退出，请查看 python.log");}));};
        backend.EnableRaisingEvents=true;
        backend.BeginOutputReadLine();backend.BeginErrorReadLine();
        web.Navigate(Origin+"index.html");
    }
    async Task Proof(){
        await Task.Delay(650);
        File.WriteAllText(Path.Combine(profile,"pages.txt"),"");
        foreach(string page in new[]{"home","clone","voices","community","design","multi","srt","queue","api","engine","settings"}){
            await view.ExecuteScriptAsync("document.querySelector('dialog[open]')?.close();nav('"+page+"')");
            await Task.Delay(350);
            var report=await view.ExecuteScriptAsync("JSON.stringify([document.querySelector('main').innerText.slice(0,140),document.body.scrollWidth,innerWidth,window.faults])");
            File.AppendAllText(Path.Combine(profile,"pages.txt"),page+" "+report+"\n");
            if(await view.ExecuteScriptAsync("!!(window.faults.length || !document.querySelector('main').innerText.trim())")=="true"){Fail("页面检查未通过 "+page);return;}
            using(var f=File.Create(Path.Combine(profile,page+".png")))await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
        }
        if(playback){
            await view.ExecuteScriptAsync("act.jobOp('edit:'+S.jobs.filter(j=>j.output)[0].id)");
            await Task.Delay(2500);
            var status=await view.ExecuteScriptAsync("JSON.stringify([doc.result,document.querySelector('#preview')?.src,document.querySelector('#preview')?.error?.message,document.querySelector('#preview')?.duration,window.faults])");
            File.WriteAllText(Path.Combine(profile,"playback.txt"),status);
            using(var f=File.Create(Path.Combine(profile,"playback.png")))await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
        }
        if(exercise){
            await view.ExecuteScriptAsync("nav('design'); act.example().then(()=>$('[data-do=submit][data-v=now]').click());");
            bool success=false;
            for(int i=0;i<170;i++){
                await Task.Delay(1500);
                var r=await view.ExecuteScriptAsync("JSON.stringify([S.engine,S.jobs[0]?.state,S.jobs[0]?.error,doc.result,document.querySelector('#preview')?.src,document.querySelector('#preview')?.error?.message,document.querySelector('#preview')?.duration,window.faults])");
                File.AppendAllText(Path.Combine(profile,"exercise.log"),r+"\n");
                if(r.Contains("failed"))break;
                if(await view.ExecuteScriptAsync("!!(document.querySelector('#preview')?.duration>0)")=="true"){success=true;break;}
            }
            if(!success){Fail("EXE synthesis or audio failed");return;}
            await view.ExecuteScriptAsync("var checkAudio=document.querySelector('#preview');checkAudio.muted=true;checkAudio.play()");
            await Task.Delay(850);
            if(await view.ExecuteScriptAsync("!!(checkAudio.currentTime>0)")!="true"){Fail("EXE playback did not advance");return;}
            File.AppendAllText(Path.Combine(profile,"exercise.log"),"PASS playback "+await view.ExecuteScriptAsync("checkAudio.currentTime")+"\n");
            await view.ExecuteScriptAsync("act.save().then(()=>act.toggle());");
            await Task.Delay(700);
            using(var f=File.Create(Path.Combine(profile,"result.png")))await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
            await view.ExecuteScriptAsync("nav('engine')");
            await Task.Delay(11000);
            if(canvas!=null){
                string state=await canvas.ExecuteScriptAsync("JSON.stringify([document.title,document.querySelectorAll('canvas').length,document.body.innerText.slice(0,300)])");
                File.WriteAllText(Path.Combine(profile,"engine-ui.txt"),state);
                using(var f=File.Create(Path.Combine(profile,"comfy.png")))await canvas.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,f);
            }
        }
        File.WriteAllText(Path.Combine(profile,"passed.txt"),DateTime.Now.ToString());
        closing=true;Close();
    }
}
