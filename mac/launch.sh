#!/bin/zsh
# FIVE.app launcher: makes sure MySQL and the server are running, then opens (or focuses) the arena in Chrome.
DIR="${FIVE_DIR:-$HOME/Research/five-arena}"
URL=http://localhost:8765
U=$(id -u)
mkdir -p "$DIR/logs"; exec >>"$DIR/logs/launcher.log" 2>&1
echo "=== $(date '+%Y-%m-%d %H:%M:%S') launch"

notify() { osascript -e "display notification \"$1\" with title \"FIVE.\"" >/dev/null 2>&1; }

# 1. MySQL + server login items: load them if needed and start them if they're not running
for a in mysql server; do
  plist=~/Library/LaunchAgents/com.five-arena.$a.plist
  launchctl print gui/$U/com.five-arena.$a >/dev/null 2>&1 || launchctl bootstrap gui/$U "$plist"
  launchctl kickstart gui/$U/com.five-arena.$a   # no -k: leaves an already running service alone
done

# 2. wait until the server answers and MySQL is connected
ok=0
for i in {1..60}; do
  if curl -s -m 1 "$URL/api/health" | grep -q '"ok":true'; then ok=1; break; fi
  [[ $i == 3 ]] && notify "Starting up…"
  sleep 1
done
if (( ! ok )); then
  echo "server did not come up"; tail -5 "$DIR/logs/server.log"
  osascript -e 'display alert "FIVE could not start" message "The server or database did not respond within a minute. See five-arena/logs/server.log." as critical' >/dev/null 2>&1
  exit 1
fi
echo "server ready"
[[ -n "${FIVE_NO_BROWSER:-}" ]] && exit 0   # for testing the start-up steps only

# 3. reuse the arena tab if it's already open (two copies would both talk to the treadmill) and reload it so the
#    newest version loads with the tap-to-connect prompt; otherwise open a new tab
osascript <<EOF || open -a "Google Chrome" "$URL/?launch=1"
tell application "Google Chrome"
  activate
  set found to false
  repeat with w in windows
    set i to 0
    repeat with t in tabs of w
      set i to i + 1
      if URL of t starts with "$URL" and URL of t does not contain "/focus" then
        set URL of t to "$URL/?launch=1"
        set active tab index of w to i
        set index of w to 1
        set found to true
        exit repeat
      end if
    end repeat
    if found then exit repeat
  end repeat
  if not found then
    if (count of windows) = 0 then make new window
    set URL of (make new tab at end of tabs of front window) to "$URL/?launch=1"
  end if
end tell
EOF
echo "chrome ready"
