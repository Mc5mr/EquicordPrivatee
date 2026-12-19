/* SPDX-License-Identifier: GPL-3.0-or-later */
using System;
using System.IO;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
public static class ArtocordUpdateHelper {
 static string Quote(string value) { return "\""+value.Replace("\\","\\\\").Replace("\"","\\\"").Replace("\r","\\r").Replace("\n","\\n")+"\""; }
 static void Status(string file,string json) { File.WriteAllText(file,json,new UTF8Encoding(false)); }
 // Electron sub-processes may still be exiting after the window closes.
 // Wait only for launchers in this installation, never terminate a sibling.
 static void WaitForLauncher(string directory) {
  var timeout=Stopwatch.StartNew();
  foreach(string name in new[]{"artocord","artocord-second"}) {
   string target=Path.GetFullPath(Path.Combine(directory,name+".exe"));
   foreach(var p in Process.GetProcessesByName(name)) using(p) {
    try {
     if(!String.Equals(p.MainModule.FileName,target,StringComparison.OrdinalIgnoreCase))continue;
     int remaining=Math.Max(0,15000-(int)timeout.ElapsedMilliseconds);
     if(!p.WaitForExit(remaining))throw new TimeoutException("Close the target KyveCord launcher and retry.");
    } catch(InvalidOperationException) {} catch(System.ComponentModel.Win32Exception) {}
   }
  }
 }
 [STAThread] public static int Main(string[] args) {
  if(args.Length!=5)return 2;
  string installer=args[0],directory=args[1],status=args[3];int parentId;
  if(!Path.IsPathRooted(installer)||!Path.IsPathRooted(directory)||!Path.IsPathRooted(status)||!int.TryParse(args[2],out parentId)||parentId<=0)return 2;
  try {
   Status(status,"{\"phase\":\"waiting-for-exit\",\"parentPid\":"+parentId+"}");
   try { using(var parent=Process.GetProcessById(parentId)) { if(!parent.WaitForExit(60000))throw new Exception("The running application did not exit. No update was installed."); } } catch(ArgumentException) { }
   if(!File.Exists(installer)||!Directory.Exists(directory))throw new Exception("The verified installer or installation folder is missing.");
   WaitForLauncher(directory);
   using(var source=File.Open(installer,FileMode.Open,FileAccess.Read,FileShare.Read))
   using(var sha=SHA256.Create()){
    var digest=BitConverter.ToString(sha.ComputeHash(source)).Replace("-","").ToLowerInvariant();
    if(!String.Equals(digest,args[4],StringComparison.Ordinal))throw new Exception("Installer digest changed.");
   var start=new ProcessStartInfo(installer,"/S --updated --force-run /D="+directory);
   start.UseShellExecute=false;start.CreateNoWindow=true;start.WindowStyle=ProcessWindowStyle.Hidden;start.WorkingDirectory=Path.GetDirectoryName(status);
   using(var process=Process.Start(start)) {
    if(process==null)throw new Exception("Installer startup failed.");
    Status(status,"{\"phase\":\"installing\",\"installerPid\":"+process.Id+"}");process.WaitForExit();
    Status(status,"{\"completed\":"+(process.ExitCode==0?"true":"false")+",\"exitCode\":"+process.ExitCode+"}");return process.ExitCode;
   }
   }
  } catch(Exception error) { try{Status(status,"{\"completed\":false,\"error\":"+Quote(error.Message)+"}");}catch{}return 1; }
 }
}
