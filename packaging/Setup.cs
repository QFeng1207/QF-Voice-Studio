using System;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Diagnostics;
using System.Reflection;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Microsoft.Win32;
[assembly: AssemblyProduct("QF STUDIO Setup")]
[assembly: AssemblyTitle("QF STUDIO 安装程序")]
class Setup:Form {
#if FULL
    static readonly bool full=true;
    const string edition="完整环境版";
#else
    static readonly bool full=false;
    const string edition="轻量版";
#endif
    const string app="QF STUDIO",exe=app+".exe",legacy="QF Voice Studio";
    static readonly string version=Assembly.GetExecutingAssembly().GetName().Version.ToString(3);
    static readonly string display=Assembly.GetExecutingAssembly().GetCustomAttributes(typeof(AssemblyInformationalVersionAttribute),false)
        .Cast<AssemblyInformationalVersionAttribute>().Select(a=>a.InformationalVersion).FirstOrDefault()??"v"+version;
    const string reg=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\QFVoiceStudio";
    static string target=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs",app);
    static Label label(string s,int y,int h){return new Label{Text=s,Left=34,Top=y,Width=540,Height=h};}
    static CheckBox check(string text,int x){return new CheckBox{Checked=true,Text=text,Left=x,Top=259,Width=180,Height=32};}
    TextBox dir=new TextBox{Text=target,Left=34,Top=202,Width=435};
    Button browse=new Button{Text="更改位置",Left=479,Top=199,Width=94,Height=34};
    CheckBox desktop=check("桌面快捷方式",34),menu=check("开始菜单",230),launch=check("完成后启动",412);
    Label hint=label("",304,58);
    ProgressBar bar=new ProgressBar{Top=366,Left=34,Width=540,Height=8};
    Button install=new Button{Text="安装",Top=400,Left=425,Width=148,Height=42,FlatStyle=FlatStyle.Flat,BackColor=Color.FromArgb(87,87,230),ForeColor=Color.White};
    bool busy;
    Setup(int parent){
        Text=app+" 安装向导";Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.White;AutoScaleMode=AutoScaleMode.Dpi;AutoScaleDimensions=new SizeF(96,96);
        Font=new Font("Microsoft YaHei UI",10);FormBorderStyle=FormBorderStyle.FixedDialog;
        MaximizeBox=false;StartPosition=FormStartPosition.CenterScreen;ClientSize=new Size(610,472);
        var title=label(app,28,50);title.Font=new Font("Segoe UI",21,FontStyle.Bold);
        title.ForeColor=Color.FromArgb(57,66,147);
        Controls.AddRange(new Control[]{title,label(edition+"   ·   "+display+"   ·   Windows x64 + NVIDIA",82,30),
           label((full?"包含本地推理环境。":"运行环境需另行下载或导入。")+"主模型请在应用中选择已有目录或下载。",118,42),
           label("程序安装位置",170,27),dir,browse,desktop,menu,launch,hint,bar,install});
        hint.Text="仅供学习与技术交流。使用前请确认模型许可和录音授权。";
        if(parent>0){
            install.Text="更新";
            desktop.Checked=menu.Checked=false;
            dir.Enabled=browse.Enabled=install.Enabled=false;
            hint.Text="正在等待工作室退出…";
            Shown+=async(s,e)=>{
                try{
                    using(var p=Process.GetProcessById(parent)){
                        if(!await Task.Run(()=>p.WaitForExit(30000)))throw new IOException("请先退出工作室后再更新。");
                    }
                }catch(ArgumentException){} // The previous process already exited.
                catch(Exception ex){hint.Text=ex.Message;install.Enabled=true;return;}
                if(!IsDisposed){install.Enabled=true;install.PerformClick();}
            };
        }
        FormClosing+=(s,e)=>e.Cancel=busy;
        browse.Click+=(s,e)=>{using(var f=new FolderBrowserDialog{Description="选择程序的上级目录"})if(f.ShowDialog()==DialogResult.OK)dir.Text=Path.Combine(f.SelectedPath,app);};
        install.Click+=async(s,e)=>{
            if(busy)return;
            busy=true;install.Enabled=dir.Enabled=browse.Enabled=false;
            try{
                string path=Path.GetFullPath(dir.Text.Trim());
                bool d=desktop.Checked,m=menu.Checked;
                var progress=new Progress<int>(p=>{bar.Value=p;hint.Text=p<30?"正在安装应用组件…":p==30?"正在校验运行环境…":p<99?"正在解压运行环境… "+p+"%":"正在检查程序…";});
                await Task.Run(()=>Install(path,d,m,progress,false));
                if(launch.Checked)Process.Start(Path.Combine(path,exe));
                else MessageBox.Show("安装完成。",Text);
                busy=false;Close();
            }catch(Exception ex){hint.Text=ex.Message;busy=false;install.Enabled=dir.Enabled=browse.Enabled=true;}
        };
    }
    static void Shortcut(string folder,string path,bool create,bool migrate){
        string oldLink=Path.Combine(folder,legacy+".lnk"),newLink=Path.Combine(folder,app+".lnk");
        if(!create&&!(migrate&&File.Exists(oldLink)))return;
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
        string target=Path.Combine(path,exe);
        bool owned=migrate&&File.Exists(oldLink)&&String.Equals((string)shell.CreateShortcut(oldLink).TargetPath,
            Path.Combine(path,legacy+".exe"),StringComparison.OrdinalIgnoreCase);
        if(!create&&!owned)return;
        if(File.Exists(newLink)&&!String.Equals((string)shell.CreateShortcut(newLink).TargetPath,target,StringComparison.OrdinalIgnoreCase)){
            if(!owned)return;
            newLink=oldLink;
        }
        dynamic link=shell.CreateShortcut(newLink);
        link.TargetPath=target;link.WorkingDirectory=path;link.IconLocation=target+",0";link.Save();
        if(owned&&newLink!=oldLink)File.Delete(oldLink);
    }
    static void Install(string path,bool desktop,bool menu,IProgress<int> progress,bool checkOnly){
        path=Path.GetFullPath(path).TrimEnd('\\');
        if(path.Length<4||path.Length>82||path.StartsWith(@"\\"))throw new IOException("请使用长度不超过 82 字符的本地安装目录。");
        bool update=File.Exists(Path.Combine(path,"qf-install.json")),migrate=false;
        if(!update&&Directory.Exists(path)&&Directory.EnumerateFileSystemEntries(path).Any())throw new IOException("目录已有文件。请选择空目录或现有 QF 安装位置。");
        if(update){
            if(checkOnly)throw new IOException("验收目录已存在。");
            var map=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(File.ReadAllText(Path.Combine(path,"qf-install.json")));
            string previous=(string)map["name"];
            migrate=previous==legacy;
            if((!migrate&&previous!=app)||!File.Exists(Path.Combine(path,previous+".exe")))throw new IOException("旧版安装清单无效。");
            foreach(var p in Process.GetProcessesByName(previous)){
                using(p){
                    try{if(String.Equals(p.MainModule.FileName,Path.Combine(path,previous+".exe"),StringComparison.OrdinalIgnoreCase))throw new IOException("请先退出正在运行的工作室。");}
                    catch(InvalidOperationException){}
                }
            }
        }
        var drive=new DriveInfo(Path.GetPathRoot(path));
        if(drive.AvailableFreeSpace<(full?7200000000L:700000000L))throw new IOException("可用磁盘空间不足，请更改安装目录。");
        string stage=path+".new-"+Guid.NewGuid().ToString("N").Substring(0,6),backup=path+".previous-"+DateTime.Now.ToString("yyyyMMddHHmmss");
        Directory.CreateDirectory(stage);
        using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("client"))
        using(var z=new ZipArchive(stream,ZipArchiveMode.Read)){
            int i=0;
            foreach(var item in z.Entries){
                string dest=Path.GetFullPath(Path.Combine(stage,item.FullName));
                if(!dest.StartsWith(stage+"\\",StringComparison.OrdinalIgnoreCase))throw new IOException("无效安装项。");
                Directory.CreateDirectory(Path.GetDirectoryName(dest));
                item.ExtractToFile(dest);
                if(++i%20==0)progress.Report(i*29/z.Entries.Count);
            }
        }
        progress.Report(30);
        var psi=new ProcessStartInfo(Path.Combine(stage,@"py\python.exe"),"-B -u deploy.py"+(full?" \""+Application.ExecutablePath+"\"":""));
        psi.CreateNoWindow=true;psi.UseShellExecute=false;psi.WorkingDirectory=stage;
        psi.RedirectStandardOutput=psi.RedirectStandardError=true;
        psi.EnvironmentVariables["PYTHONUTF8"]="1";
        using(var p=Process.Start(psi)){
            string line;
            while((line=p.StandardOutput.ReadLine())!=null){int pos;if(Int32.TryParse(line,out pos))progress.Report(pos);}
            var err=p.StandardError.ReadToEnd();
            p.WaitForExit();
            if(p.ExitCode!=0)throw new IOException("组件安装失败。"+err.Substring(Math.Max(0,err.Length-260)));
        }
        if(!checkOnly){
            var test=new ProcessStartInfo(Path.Combine(stage,exe),"--self-test"){WorkingDirectory=stage,UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden};
            using(var p=Process.Start(test)){
                if(!p.WaitForExit(70000)){p.Kill();throw new IOException("无法启动新版。已保留现有版本。");}
                if(p.ExitCode!=0||!File.Exists(Path.Combine(stage,@"proof\passed.txt")))throw new IOException("新版未通过窗口检查。请检查 WebView2，旧版保留。");
            }
        }
        bool moved=false,swapped=false,keptEngine=false;
        try{
            if(update){Directory.Move(path,backup);moved=true;}
            else if(Directory.Exists(path))Directory.Delete(path,false);
            Directory.Move(stage,path);swapped=true;
            if(!full&&update&&Directory.Exists(Path.Combine(backup,"engine"))){
                Directory.Move(Path.Combine(backup,"engine"),Path.Combine(path,"engine"));keptEngine=true;
            }
            if(!checkOnly){
                using(var key=Registry.CurrentUser.CreateSubKey(reg)){
                    key.SetValue("DisplayName",app);key.SetValue("DisplayVersion",version);key.SetValue("Publisher","QFeng1207");
                    key.SetValue("InstallLocation",path);key.SetValue("DisplayIcon",Path.Combine(path,exe));
                    key.SetValue("UninstallString","\""+Path.Combine(path,"Uninstall.exe")+"\"");
                }
            }
        }catch{
            if(keptEngine)Directory.Move(Path.Combine(path,"engine"),Path.Combine(backup,"engine"));
            if(swapped)Directory.Move(path,stage);
            if(moved)Directory.Move(backup,path);
            throw;
        }
        // After a successful swap, refresh only shortcuts and startup entries for this installation.
        if(!checkOnly){
            try{
                if(migrate)using(var key=Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run",true)){
                    if(key!=null&&String.Equals((string)key.GetValue("QFVoiceStudio"),"\""+Path.Combine(path,legacy+".exe")+"\"",StringComparison.OrdinalIgnoreCase))
                        key.SetValue("QFVoiceStudio","\""+Path.Combine(path,exe)+"\"");
                }
                Shortcut(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),path,desktop,migrate);
                Shortcut(Environment.GetFolderPath(Environment.SpecialFolder.Programs),path,menu,migrate);
            }catch(Exception ex){
                MessageBox.Show("QF STUDIO 已安装。快捷方式或开机启动项未能更新，请从安装目录启动。\n"+ex.Message,app);
            }
        }
        progress.Report(100);
    }
    [STAThread] static int Main(string[] args){
        Application.EnableVisualStyles();
        if(args.Length==2&&args[0]=="--verify"){
            try{
                string path=Path.GetFullPath(args[1]);
                if(Directory.Exists(path))throw new IOException("请选择新目录");
                Install(path,false,false,new Progress<int>(),true);
                return 0;
            }catch(Exception ex){Console.Error.WriteLine(ex.ToString());return 1;}
        }
        using(var key=Registry.CurrentUser.OpenSubKey(reg))if(key!=null)target=(string)key.GetValue("InstallLocation",target);
        int parent=0;
        if(args.Length==3&&args[0]=="--update"&&
           String.Equals(Path.GetFullPath(args[2]).TrimEnd('\\'),target.TrimEnd('\\'),StringComparison.OrdinalIgnoreCase)&&
           File.Exists(Path.Combine(target,"qf-install.json"))){
            Int32.TryParse(args[1],out parent);
        }
        Application.Run(new Setup(parent));return 0;
    }
}
