// SPDX-License-Identifier: GPL-3.0-or-later
using System;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Diagnostics;
using Forms = System.Windows.Forms;
class KyvePaint {
    static Button ActionButton(string label,Action action){
        var b=new Button{Content=label,Margin=new Thickness(4),Padding=new Thickness(10,5,10,5),
            Background=new SolidColorBrush(Color.FromRgb(51,62,93)),Foreground=Brushes.White,BorderThickness=new Thickness(0)};
        b.Click+=delegate{action();};return b;
    }
    [STAThread] static int Main(string[] a) {
        if(a.Length!=2)return 2;
        var parent=Process.GetProcessById(int.Parse(a[0]));
        bool ar=a[1]=="ar";
        var rect=Forms.Screen.FromPoint(Forms.Cursor.Position).Bounds;
        var w=new Window{Title="Kyve · SharePainter",WindowStyle=WindowStyle.None,AllowsTransparency=true,
            Background=Brushes.Transparent,ResizeMode=ResizeMode.NoResize,Topmost=true,ShowInTaskbar=false};
        var grid=new Grid();w.Content=grid;
        var canvas=new Canvas{Background=new SolidColorBrush(Color.FromArgb(1,0,0,0)),Cursor=Cursors.Pen};
        grid.Children.Add(canvas);
        var bar=new StackPanel{Orientation=Orientation.Horizontal,VerticalAlignment=VerticalAlignment.Center};
        grid.Children.Add(new Border{Background=new SolidColorBrush(Color.FromRgb(21,25,40)),CornerRadius=new CornerRadius(18),
            Padding=new Thickness(12,7,12,7),Margin=new Thickness(0,16,0,0),VerticalAlignment=VerticalAlignment.Top,
            HorizontalAlignment=HorizontalAlignment.Center,Child=bar});
        bar.Children.Add(new TextBlock{Text="Kyve",Foreground=Brushes.LightSkyBlue,FontWeight=FontWeights.Bold,VerticalAlignment=VerticalAlignment.Center});
        var picker=ActionButton("       ",delegate{});picker.Background=Brushes.Turquoise;
        picker.Click+=delegate{
           using(var d=new Forms.ColorDialog()){if(d.ShowDialog()==Forms.DialogResult.OK)
              picker.Background=new SolidColorBrush(Color.FromRgb(d.Color.R,d.Color.G,d.Color.B));}
        };
        bar.Children.Add(picker);
        var size=new Slider{Minimum=2,Maximum=24,Value=5,Width=90,VerticalAlignment=VerticalAlignment.Center};
        bar.Children.Add(size);
        var text=new TextBox{Width=156,MaxLength=120,VerticalContentAlignment=VerticalAlignment.Center,
            ToolTip=ar?"اكتب ثم اضغط مكان النص":"Type then click",Margin=new Thickness(5)};
        bar.Children.Add(text);
        Action undo=delegate{if(canvas.Children.Count>0)canvas.Children.RemoveAt(canvas.Children.Count-1);};
        bar.Children.Add(ActionButton(ar?"تراجع":"Undo",undo));
        bar.Children.Add(ActionButton(ar?"مسح":"Clear",delegate{canvas.Children.Clear();}));
        var close=ActionButton(ar?"إغلاق · Esc":"Close · Esc",w.Close);close.Background=Brushes.Crimson;bar.Children.Add(close);
        Polyline line=null;
        canvas.MouseLeftButtonDown+=(sender,e)=>{
            Point p=e.GetPosition(canvas);
            if(canvas.Children.Count>=500)canvas.Children.RemoveAt(0);
            if(!String.IsNullOrWhiteSpace(text.Text)){
                var note=new TextBlock{Text=text.Text,Foreground=picker.Background,FontSize=16+size.Value*2,FontWeight=FontWeights.Bold};
                Canvas.SetLeft(note,p.X);Canvas.SetTop(note,p.Y);canvas.Children.Add(note);text.Clear();return;
            }
            line=new Polyline{Stroke=picker.Background,StrokeThickness=size.Value,StrokeStartLineCap=PenLineCap.Round,
                StrokeEndLineCap=PenLineCap.Round,StrokeLineJoin=PenLineJoin.Round};
            line.Points.Add(p);line.Points.Add(new Point(p.X+.1,p.Y));
            canvas.Children.Add(line);canvas.CaptureMouse();
        };
        canvas.MouseMove+=(sender,e)=>{
            if(line!=null && e.LeftButton==MouseButtonState.Pressed && line.Points.Count<4096){
                var p=e.GetPosition(canvas);
                if((p-line.Points[line.Points.Count-1]).LengthSquared>=2)line.Points.Add(p);
            }
        };
        canvas.MouseLeftButtonUp+=delegate{canvas.ReleaseMouseCapture();line=null;};
        canvas.LostMouseCapture+=delegate{line=null;};
        w.PreviewKeyDown+=(sender,e)=>{
            if(e.Key==Key.Escape)w.Close();
            if(e.Key==Key.Z && Keyboard.Modifiers==ModifierKeys.Control && !text.IsFocused)undo();
        };
        w.SourceInitialized+=delegate{
            var transform=PresentationSource.FromVisual(w).CompositionTarget.TransformFromDevice;
            var origin=transform.Transform(new Point(rect.Left,rect.Top));
            var dimensions=transform.Transform(new Vector(rect.Width,rect.Height));
            w.Left=origin.X;w.Top=origin.Y;w.Width=dimensions.X;w.Height=dimensions.Y;
        };
        parent.Exited+=delegate{w.Dispatcher.BeginInvoke(new Action(w.Close));};
        parent.EnableRaisingEvents=true;
        if(a[1]=="test")w.ContentRendered+=delegate{w.Close();};
        w.ShowDialog();return 0;
    }
}
