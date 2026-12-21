set -x
unstick() { adb shell uiautomator dump /sdcard/a.xml >/dev/null; adb pull /sdcard/a.xml a.xml >/dev/null; P=$(python3 -c "
import re
t=open('a.xml',encoding='utf-8').read(); m=[n for n in re.findall(r'<node[^>]*>',t) if 'aerr_wait' in n]
if m: a=list(map(int,re.findall(r'[0-9]+',re.search(r'bounds=.([^ ]*)',m[0]).group(1)))); print((a[0]+a[2])//2,(a[1]+a[3])//2)"); if [ -n "$P" ]; then adb shell input tap $P; sleep 10; fi; true; }
timeout 560 python3 srv.py >srv.log 2>&1 &
adb install -r v1.apk
adb shell input keyevent KEYCODE_HOME; sleep 25
unstick
adb logcat -c
if [ "$PART" = affichage ]; then
k=0
S() { k=$((k+1)); adb shell am force-stop be.duo.widget; adb shell am start -W -n be.duo.widget/.MainActivity --ez demo true "$@"; sleep 3; unstick; adb exec-out screencap -p > shot$k.png; echo "VUE $k: $*"; }
S --ez bcp true; S --ez bcp true --es theme crottes; S --es theme chats; S --es theme clair --ez bcp true
S --es off jours,question,bouton; S --es off comptes,bouton --es theme canards; S --es off jours,question,listes,dates,coeurs,comptes,bouton; S --es off comptes --ez bcp true --es theme fantomes
S --es theme coeurs; S --es theme dinos; S --es theme pizza; S --es theme peches
echo "=== plantages"; adb logcat -d -b crash | tail -40; exit 0
fi
for essai in 1 2 3; do
unstick
adb shell am force-stop be.duo.widget
adb shell am start -W -n be.duo.widget/.MainActivity --ez demo true --ez simple true; sleep 4
adb shell uiautomator dump /sdcard/u.xml; adb pull /sdcard/u.xml u.xml
python3 - <<'E'
import re,subprocess
t=open('u.xml',encoding='utf-8').read()
m=re.search(r'text="Ajouter[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',t)
print('bouton ajouter:',bool(m))
if m:
    a=list(map(int,m.groups())); subprocess.run(['adb','shell','input','tap',str((a[0]+a[2])//2),str((a[1]+a[3])//2)])
E
sleep 5; adb exec-out screencap -p > shot5.png
adb shell uiautomator dump /sdcard/v.xml; adb pull /sdcard/v.xml v.xml
python3 - <<'E'
import re,subprocess
t=open('v.xml',encoding='utf-8').read()
m=re.search(r'text="(?:Add automatically|Add to home screen|Add)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',t,re.I)
print('confirmation:',bool(m))
if m:
    a=list(map(int,m.groups())); subprocess.run(['adb','shell','input','tap',str((a[0]+a[2])//2),str((a[1]+a[3])//2)])
E
sleep 5; adb shell input keyevent KEYCODE_HOME; sleep 5
unstick
adb shell uiautomator dump /sdcard/w.xml; adb pull /sdcard/w.xml w.xml; grep -q 'Envoyer un c' w.xml && break
done
adb shell uiautomator dump /sdcard/w.xml; adb pull /sdcard/w.xml w.xml
XY=$(python3 -c "
import re
t=open('w.xml',encoding='utf-8').read()
m=[n for n in re.findall(r'<node[^>]*>',t) if 'Envoyer un c' in n]
a=list(map(int,re.findall(r'\d+',re.search(r'bounds=\"([^\"]*)',m[0]).group(1)))); print((a[0]+a[2])//2,(a[1]+a[3])//2)")
echo "COEUR EN: $XY"
T() { adb shell input tap $XY; }
T; T; T; adb exec-out screencap -p > shot2.png; sleep 2; adb exec-out screencap -p > shot3.png; sleep 6; adb exec-out screencap -p > shot4.png; echo "--1"; cat srv.log
touch conflit; T; sleep 9; echo "--2 conflit"; cat srv.log
adb shell svc wifi disable; adb shell svc data disable; sleep 4; T; T; sleep 6; adb exec-out screencap -p > shot5.png; echo "--3 coupe"; cat srv.log
adb shell svc wifi enable; adb shell svc data enable; for i in 1 2 3 4 5 6 7 8; do sleep 6; grep -q '"total": 6' srv.log && break; done; adb exec-out screencap -p > shot6.png; echo "--4 retour"; cat srv.log
adb shell dumpsys activity top | grep -m1 ACTIVITY
adb shell dumpsys jobscheduler be.duo.widget | grep -E "JOB #" | head
echo "=== plantages"; adb logcat -d -b crash | tail -40
pkill -f srv.py; true
