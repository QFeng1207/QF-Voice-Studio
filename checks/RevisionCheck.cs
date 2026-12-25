using System;
using System.IO;
using System.Threading.Tasks;
partial class StudioWindow {
    string TestWave(){return Path.GetFullPath(Path.Combine(Home,"../../checks/verified/QF-Voice-Studio试听.wav"));}
    async Task RevisionCheck(string script="revision.js"){
        try{
            await Task.Delay(780);
            pixelRatio=json.Deserialize<double>(await view.ExecuteScriptAsync("devicePixelRatio"));
            SetViewport(1430,900);
            await Task.Delay(370);
            Verify("isolated QA profile",profile.Contains("qa-"));
            Verify("window and tray share icon",Icon!=null&&tray.Icon==Icon);
            Verify("window and tray show QF STUDIO",Text=="QF STUDIO"&&tray.Text==Text);
            var program=File.ReadAllText(Path.Combine(Home,"../../checks",script));
            await view.ExecuteScriptAsync("window.qa={events:[],file:"+json.Serialize(TestWave())+"};\n"+program);
            for(int n=0;n<5200;n++){
                await Task.Delay(120);
                var events=json.Deserialize<string[]>(await view.ExecuteScriptAsync("qa.events.splice(0)"));
                foreach(var message in events)Note(message);
                var action=json.Deserialize<string>(await view.ExecuteScriptAsync("qa.action||''"));
                if(action=="done"){
                    foreach(var message in json.Deserialize<string[]>(await view.ExecuteScriptAsync("qa.events.splice(0)")))Note(message);
                    closing=true;Close();return;
                }
                if(action=="checkSettings"){
                    var saved=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(File.ReadAllText(Path.Combine(profile,"settings.json")));
                    Verify("disabled player stored in settings.json",!(bool)saved["bottomPlayer"]&&(bool)saved["metrics"]);
                    await view.ExecuteScriptAsync("qa.action=''");
                    continue;
                }
                if(action=="error")throw new Exception(await view.ExecuteScriptAsync("qa.error"));
                if(action=="narrow"||action=="wide"){
                    if(action=="narrow")SetViewport(980,640);else SetViewport(1430,900);
                    await Task.Delay(380);
                }else if(action=="click"){
                    var xy=json.Deserialize<int[]>(await view.ExecuteScriptAsync("qa.xy"));
                    await Mouse("mouseMoved",xy[0],xy[1]);
                    await Mouse("mousePressed",xy[0],xy[1]);
                    await Mouse("mouseReleased",xy[0],xy[1]);
                }else if(action!="")await Snapshot(action);
                if(action!="")await view.ExecuteScriptAsync("qa.action=''");
            }
            throw new TimeoutException("QA timeout");
        }catch(Exception ex){
            Note("FAIL "+ex.ToString());
        }
        Note(await view.ExecuteScriptAsync("[page,$('#toast').innerText,window.faults,S.engine,S.jobs.map(j=>[j.id,j.state,j.error])]"));
        await Snapshot("failure");Fail("Revision check failed");
    }
}
