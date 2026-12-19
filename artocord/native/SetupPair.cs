// SPDX-License-Identifier: GPL-3.0-or-later
using System;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading.Tasks;
[assembly:AssemblyTitle("kyvecord Setup")]
[assembly:AssemblyProduct("kyvecord")]
[assembly:AssemblyVersion("169.0.1.0")]
[assembly:AssemblyFileVersion("169.0.1.0")]
class SetupPair : Form {
 const string build = "169.0.1";
 static readonly string[] hashes = { "MAIN_DIGEST", "SECOND_DIGEST" };
 static readonly string[] slots = {"Main","Second"};
 static readonly string[] names = {"artocord.exe","artocord-second.exe"};
 static readonly string[] labels = {"الرئيسية","الثانية"};
 static readonly string basePath=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","KyvecordDesktop");
 static string Exe(int i){return Path.Combine(basePath,slots[i],names[i]);}
 static string Hash(Stream s){using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(s)).Replace("-","").ToLowerInvariant();}
 static Stream Payload(int i){return Assembly.GetExecutingAssembly().GetManifestResourceStream(slots[i]+".exe");}
 static void Check(int i){
    using(var s=Payload(i))if(s==null || Hash(s)!=hashes[i])throw new IOException("ملف التثبيت ناقص. نزّل الحزمة مرة ثانية. [S01]");
    if(File.Exists(Exe(i))){
       var v=FileVersionInfo.GetVersionInfo(Exe(i));
       if(new Version(v.FileMajorPart,v.FileMinorPart,v.FileBuildPart)>new Version(build))
          throw new IOException("عندك إصدار أحدث. ما رجّعنا إصدار أقدم. [S02]");
    }
 }
 static void Install(int i){
    string folder=Path.Combine(Path.GetTempPath(),"kyvecord-"+Guid.NewGuid().ToString("N"));
    string file=Path.Combine(folder,"kyvecord-"+slots[i]+"-Setup.exe");
    Directory.CreateDirectory(folder);
    try{
       using(var input=Payload(i))using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None))input.CopyTo(output);
       using(var input=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read)){
          if(Hash(input)!=hashes[i])throw new IOException("تعذر التحقق من ملف التثبيت. [S03]");
          using(var p=Process.Start(new ProcessStartInfo(file,"/S"){UseShellExecute=false,WorkingDirectory=folder})){
             p.WaitForExit();
             if(p.ExitCode!=0)throw new IOException("اقفل النسختين من جنب الساعة وجرّب من جديد. تأكد من مساحة قرص النظام. [S04 / "+p.ExitCode+"]");
          }
       }
       string info=Path.Combine(basePath,slots[i],"resources","channel.json");
       if(!File.Exists(Exe(i))||!File.Exists(info)||!File.ReadAllText(info).Contains("\"version\":\""+build+"\"")||
           !File.ReadAllText(info).Contains("\"channel\":\""+(i==0?"stable":"second")+"\""))
           throw new IOException("ملفات المشغّل ما اكتملت. [S05]");
    } finally {try {File.Delete(file);Directory.Delete(folder,false);} catch{}}
 }
 CheckBox[] selected=new CheckBox[2];
 Button action;
 Label status;
 ProgressBar bar;
 bool busy=false,done=false;
 Label TextRow(string text,int x,int y,int w,int h,float size,bool bold,Color color){
   Label label=new Label{Text=text,Left=x,Top=y,Width=w,Height=h,TextAlign=ContentAlignment.MiddleLeft,RightToLeft=RightToLeft.Yes,ForeColor=color,Font=new Font("Segoe UI",size,bold?FontStyle.Bold:FontStyle.Regular)};
   Controls.Add(label);return label;
 }
 SetupPair(){
    AutoScaleMode=AutoScaleMode.Dpi;AutoScaleDimensions=new SizeF(96,96);
    Text="kyvecord Setup  ·  "+build; Icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
    ClientSize=new Size(554,426);FormBorderStyle=FormBorderStyle.FixedSingle;MaximizeBox=false;
    StartPosition=FormStartPosition.CenterScreen;BackColor=Color.FromArgb(20,20,28);ForeColor=Color.White;
    Font=new Font("Segoe UI",11); Color lavender=Color.FromArgb(205,185,255);
    TextRow("kyvecord   /   169.0.1",26,17,502,29,11,true,lavender).RightToLeft=RightToLeft.No;
    TextRow("تثبيت وإصلاح التشغيل",26,49,502,41,18,true,Color.White);
    TextRow("اقفل النسختين من جنب الساعة. حساباتك واشتراكك تبقى في مكانها.",26,95,502,34,10,false,Color.Gainsboro);
    for(int i=0;i<2;i++){
       var box=new CheckBox{Text="  "+labels[i]+"    /    "+slots[i],Checked=true,Left=26,Top=142+46*i,Width=502,Height=39,RightToLeft=RightToLeft.Yes,Padding=new Padding(9,1,12,1),BackColor=Color.FromArgb(40,40,53),ForeColor=i==0?lavender:Color.FromArgb(153,204,255)};
       selected[i]=box;Controls.Add(box);
    }
    TextRow("تشمل ملفات صوت PURIFY من طرف ثالث. تقدر ترجع للصوت الأصلي من StereoInstaller.",26,235,502,47,10,false,Color.Silver);
    bar=new ProgressBar{Left=26,Top=290,Height=6,Width=502};Controls.Add(bar);
    status=TextRow("اختر النسخة أو ثبّت الاثنين مع بعض.",26,300,502,54,10,false,Color.White);
    action=new Button{Left=26,Top=361,Height=43,Width=502,Text="بدء التثبيت",BackColor=lavender,ForeColor=Color.FromArgb(25,19,39),FlatStyle=FlatStyle.Flat,Font=new Font("Segoe UI",11,FontStyle.Bold)};
    action.FlatAppearance.BorderSize=0;action.Click+=Run;Controls.Add(action);
    FormClosing+=(a,e)=>{if(busy)e.Cancel=true;};
 }
 async void Run(object sender, EventArgs args){
   if(busy)return;
   if(done){Close();return;}
   if(!selected[0].Checked&&!selected[1].Checked){status.Text="اختر نسخة واحدة على الأقل.";return;}
   busy=true;action.Enabled=false;foreach(var box in selected)box.Enabled=false;
   int slot=0;
   try{
     bar.Value=5;status.Text="نتأكد من ملفات التثبيت…";
     for(slot=0;slot<2;slot++)if(selected[slot].Checked){int n=slot;await Task.Run(()=>Check(n));}
     for(slot=0;slot<2;slot++)if(selected[slot].Checked){
       int n=slot;status.Text="نثبّت النسخة "+labels[n]+"…";bar.Value=20+40*n;
       await Task.Run(()=>Install(n));
       selected[n].Checked=false;
     }
     done=true;bar.Value=100;status.Text="تم التثبيت. افتح كل نسخة من اختصارها الجديد على سطح المكتب.";action.Text="تم";
   } catch(Exception err){
      status.Text="ما اكتمل تثبيت النسخة "+labels[Math.Min(slot,1)]+". تقدر تعيد المحاولة.";
      MessageBox.Show(this,err.Message,"kyvecord",MessageBoxButtons.OK,MessageBoxIcon.Warning);
      action.Text="إعادة المحاولة";bar.Value=0;
   } finally{busy=false;action.Enabled=true;foreach(var box in selected)box.Enabled=!done;}
 }
 [STAThread] static int Main(string[] args){
   try{
    Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
    if(args.Length==1&&args[0]=="--verify-only"){Check(0);Check(1);using(var w=new SetupPair()){if(!w.selected[0].Checked||!w.selected[1].Checked)return 2;}return 0;}
    Application.Run(new SetupPair());return 0;
   }catch(Exception err){if(args.Length==0)MessageBox.Show(err.Message,"kyvecord Setup");return 1;}
 }
}
