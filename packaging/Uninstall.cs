using System;
using System.IO;
using System.Drawing;
using System.Linq;
using System.Diagnostics;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Microsoft.Win32;
[assembly: System.Reflection.AssemblyProduct("QF STUDIO")]
[assembly: System.Reflection.AssemblyTitle("QF STUDIO 卸载程序")]
class RemoveDialog:Form{
    static string home,profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"QF Voice Studio");
    const string reg=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\QFVoiceStudio";
    static string[] groups={"程序与运行环境","模型权重","音色库","工程、备份与生成结果","配置、历史与工作流","缓存和日志"};
    static string[] subdirs={"","models","voices","projects,outputs,backups","database,presets,workflows","cache,logs"};
    readonly CheckedListBox picks=new CheckedListBox{Dock=DockStyle.Fill,CheckOnClick=true,HorizontalScrollbar=true};
    readonly List<string>[] locs=new List<string>[6];
    static string root;
    static long Bytes(string d){
        if(File.Exists(d))return new FileInfo(d).Length;
        if(!Directory.Exists(d)||File.GetAttributes(d).HasFlag(FileAttributes.ReparsePoint))return 0;
        return Directory.EnumerateFileSystemEntries(d).Sum(x=>Bytes(x));
    }
    static bool Inside(string parent,string item){return Path.GetFullPath(item).StartsWith(Path.GetFullPath(parent).TrimEnd('\\')+"\\",StringComparison.OrdinalIgnoreCase);}
    static bool Safe(string parent,string item){
        if(!Inside(parent,item))return false;
        for(var d=new DirectoryInfo(Path.GetDirectoryName(item));d!=null;d=d.Parent){
            if(d.Exists&&d.Attributes.HasFlag(FileAttributes.ReparsePoint))return false;
            if(d.FullName.Equals(Path.GetFullPath(parent),StringComparison.OrdinalIgnoreCase))return true;
        }
        return false;
    }
    static void RemoveEmpty(string folder){
        foreach(string dir in Directory.GetDirectories(folder)){
            if(File.GetAttributes(dir).HasFlag(FileAttributes.ReparsePoint))continue;
            RemoveEmpty(dir);
            if(!Directory.EnumerateFileSystemEntries(dir).Any())Directory.Delete(dir,false);
        }
    }
    static void RemoveTree(string parent,string item){
        if(!Safe(parent,item))throw new IOException("已跳过外部目录和链接");
        if(File.Exists(item)){File.Delete(item);return;}
        if(!Directory.Exists(item))return;
        if(File.GetAttributes(item).HasFlag(FileAttributes.ReparsePoint))throw new IOException("已跳过链接 "+item);
        foreach(string p in Directory.GetFileSystemEntries(item))RemoveTree(parent,p);
        Directory.Delete(item,false);
    }
    RemoveDialog(){
        Text="卸载 QF STUDIO";Size=new Size(790,500);StartPosition=FormStartPosition.CenterScreen;
        Font=new Font("Microsoft YaHei UI",10);Padding=new Padding(20);
        var info=new Label{Text="勾选需要移除的项目。外部模型库与自定义数据目录始终保留。\n正在统计实际占用空间…",Height=76,Dock=DockStyle.Top};
        var go=new Button{Text="卸载选中内容",Dock=DockStyle.Bottom,Height=46,Enabled=false};
        Controls.Add(picks);Controls.Add(info);Controls.Add(go);
        Shown+=async(s,e)=>{
            try{
                string cfg=Path.Combine(profile,"settings.json");
                var opts=File.Exists(cfg)?new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(File.ReadAllText(cfg)):new Dictionary<string,object>();
                root=Path.Combine(profile,"QF Voice Studio Data");
                var userRoot=opts.ContainsKey("root")?Path.GetFullPath(opts["root"].ToString()):root;
                for(int i=0;i<6;i++){
                    var set=locs[i]=new List<string>();
                    var labels=new List<string>();
                    if(i==0){set.Add(home);labels.Add(home);}
                    else foreach(string dir in subdirs[i].Split(',')){
                        string p=opts.ContainsKey(dir)?Path.GetFullPath(opts[dir].ToString()):Path.Combine(userRoot,dir);
                        bool owned=p.Equals(Path.Combine(root,dir),StringComparison.OrdinalIgnoreCase)&&!Inside(p,home);
                        labels.Add(p+(owned?"":"（保留）"));
                        if(owned)set.Add(p);
                    }
                    if(i==4)set.AddRange(new[]{cfg,Path.Combine(profile,"speech-api.json"),Path.Combine(profile,"astrbot-link.json")});
                    long size=await System.Threading.Tasks.Task.Run(()=>set.Sum(p=>Bytes(p)));
                    picks.Items.Add(groups[i]+"  ·  "+(size/1e9).ToString("0.000")+" GB  ·  "+String.Join("，",labels),i==0);
                }
                info.Text="勾选需要移除的项目。外部模型库和自定义目录保留。\n未选中的数据不会删除。";go.Enabled=true;
            }catch(Exception ex){info.Text=ex.Message;}
        };
        go.Click+=(s,e)=>{
            try{
                if(picks.CheckedItems.Count==0)return;
                var chosen=picks.CheckedIndices.Cast<int>().ToArray();
                var paths=chosen.SelectMany(i=>locs[i]).Distinct().ToArray();
                if(MessageBox.Show("将永久移除以下项目，合计 "+(paths.Sum(p=>Bytes(p))/1e9).ToString("0.000")+" GB。\n\n"+String.Join("\n",paths),Text,MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
                foreach(int i in chosen){
                    if(i==0){
                        string manifest=Path.Combine(home,"qf-install.json");
                        Dictionary<string,object> map=new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(File.ReadAllText(manifest));
                        if((string)map["name"]!="QF STUDIO")throw new IOException("无效程序目录");
                        foreach(string rel in (System.Collections.IEnumerable)map["files"]){
                            string p=Path.Combine(home,rel);
                            if(Safe(home,p)&&File.Exists(p))File.Delete(p);
                        }
                        string engine=Path.Combine(home,"engine"),files=Path.Combine(engine,"qf-runtime-files.txt");
                        if(File.Exists(files)&&Safe(home,files)){
                            foreach(string rel in File.ReadAllLines(files)){
                                string p=Path.Combine(engine,rel);
                                if(Safe(engine,p)&&File.Exists(p))File.Delete(p);
                            }
                            File.Delete(files);
                        }
                        RemoveEmpty(home);
                        File.Delete(manifest);
                        if(!Directory.EnumerateFileSystemEntries(home).Any())Directory.Delete(home,false);
                        foreach(var f in new[]{Environment.SpecialFolder.DesktopDirectory,Environment.SpecialFolder.Programs})
                        foreach(var label in new[]{"QF STUDIO","QF Voice Studio"}){
                            string link=Path.Combine(Environment.GetFolderPath(f),label+".lnk");
                            if(File.Exists(link)){
                                dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                                if(String.Equals((string)shell.CreateShortcut(link).TargetPath,Path.Combine(home,"QF STUDIO.exe"),StringComparison.OrdinalIgnoreCase))File.Delete(link);
                            }
                        }
                        using(var key=Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run",true)){
                            if(key!=null&&(string)key.GetValue("QFVoiceStudio")=="\""+Path.Combine(home,"QF STUDIO.exe")+"\"")
                                key.DeleteValue("QFVoiceStudio",false);
                        }
                        Registry.CurrentUser.DeleteSubKeyTree(reg,false);
                    }else foreach(var path in locs[i])RemoveTree(profile,path);
                }
                MessageBox.Show("已完成。未列入安装清单的文件保留。");Close();
            }catch(Exception ex){MessageBox.Show(ex.Message);}
        };
    }
    [STAThread]static void Main(string[] args){
        Application.EnableVisualStyles();
        try{
            using(var key=Registry.CurrentUser.OpenSubKey(reg))home=key==null?"":(string)key.GetValue("InstallLocation");
            if(String.IsNullOrWhiteSpace(home)||!File.Exists(Path.Combine(home,"qf-install.json")))throw new IOException("未检测到注册的安装目录");
            if(Process.GetProcessesByName("QF STUDIO").Length>0)throw new IOException("请先退出 QF STUDIO");
            if(args.Length==0){
                if(!Inside(home,Application.ExecutablePath))throw new IOException("安装目录不匹配");
                string exe=Path.Combine(Path.GetTempPath(),"QF-Uninstall-"+Guid.NewGuid().ToString("N")+".exe");
                File.Copy(Application.ExecutablePath,exe);
                Process.Start(exe,"--remove");
            }else if(args[0]=="--remove")Application.Run(new RemoveDialog());
        }catch(Exception ex){MessageBox.Show(ex.Message);}
    }
}
