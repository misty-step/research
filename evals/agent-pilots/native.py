"""Compile the native loop from Overmind 62607daa872e. Replace only transport,
spool/supervision plumbing and shell environment for the disposable test machine.
The local bridge checks the actual overmind gate before forwarding decisions.
"""

import hashlib
import subprocess
import sys
from pathlib import Path

src = Path(sys.argv[1]).read_bytes()
assert (
    hashlib.sha256(src).hexdigest()
    == "ad7977dbf6329a3336c9c9c76435c854404383363617d535ff9b2297e3e8f84b"
)
s = src.decode()
s = s[: s.index("func relayPaid")] + s[s.index("func plainError") :]
s = (
    s[: s.index("dir := ownDirectory()")]
    + """
 cmd := exec.CommandContext(ctx,"bash","-c",command)
 cmd.WaitDelay=time.Second
 out,err:=cmd.CombinedOutput()
 return string(out),err
}
type keeper struct{ renewed chan string }
type Message struct{ ID,Text string }
type Task struct{ Brief, Effort, Model string; Env map[string]string; Ask Message }
type Note struct{ What,ID,Print string; Halted bool }
type Item struct{ Kind,Name,Text string }
type Loaded struct{ Harness,Model string; Items []Item }
type Line struct{ Loaded *Loaded }
func(k *keeper) takeIn(*Task,string)error{return nil}
func(k *keeper) waiting()[]Message{return nil}
func(k *keeper) note(Note){}
func(k *keeper) took(Message){}
func(k *keeper) write(Line){}
func(k *keeper) hasRequiredWaiting()bool{return false}
func(k *keeper) skipOptional(){}
func(k *keeper) said(b []byte){fmt.Println(string(b))}
func clean(s string) string{return s}
func fingerprint(s string)string{return s}
func encode(a any)[]byte{ b,_:=json.Marshal(a);return b }
func relayPaid(ctx context.Context,path string,b []byte)(int,[]byte,time.Duration,error){
 req,_:=http.NewRequestWithContext(ctx,"POST",os.Getenv("BRIDGE")+path,bytes.NewReader(b))
 r,err:=http.DefaultClient.Do(req)
 if err!=nil{return 0,nil,0,err}
 defer r.Body.Close()
 raw,err:=io.ReadAll(r.Body)
 return r.StatusCode,raw,0,err
}
func main(){ k:=&keeper{}; k.paid(context.Background(),Task{Brief:os.Args[1],Ask:Message{Text:os.Args[2]}}) }
"""
)
s = (
    s.replace("package runner", "package main")
    .replace('"path/filepath"', '"net/http"')
    .replace('"strconv"', '"os"')
    .replace('"syscall"', "")
)
s = s.replace(
    "body, _ := blank.JSON(spine.JSON(history), blank.Known)", "body := encode(history)"
).replace("spine.JSON", "encode")
s = "\n".join(line for line in s.splitlines() if '"overmind/internal/' not in line)
Path("/tmp/pilot-native.go").write_text(s)
subprocess.run(["go", "build", "-o", "/tmp/native", "/tmp/pilot-native.go"], check=True)
