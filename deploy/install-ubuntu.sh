#!/bin/bash
set -Eeuo pipefail
umask 022
cd "$(dirname "$0")"
fail() { echo "STOP: $*" >&2; exit 1; }
[[ $EUID == 0 ]] || fail "Run as root"
for cmd in git nginx curl systemctl flock tar useradd; do
  command -v "$cmd" >/dev/null || fail "Missing $cmd"
done
app=xiaoma-english
host=ma.humulong.cn
base=/var/lib/$app
bin=/usr/local/libexec/$app-update
units=/etc/systemd/system
site=/etc/nginx/sites-enabled/zzzz-$host
systemctl is-active --quiet nginx || fail "nginx inactive"
config=$(nginx -T) || fail "Check existing nginx configuration"
grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/sites-enabled/\*;' <<<"$config" || fail "Unexpected nginx layout"
grep -Eq '^[[:space:]]*listen[[:space:]]+(0\.0\.0\.0:)?80([ ;]|$)' <<<"$config" || fail "No existing IPv4 port 80 site"
if grep -Fqi "$host" <<<"$config"; then fail "Domain already configured"; fi
for path in "$site" "$base" "$bin" "$units/$app.service" "$units/$app.timer"; do
  [[ ! -e $path && ! -L $path ]] || fail "Existing $path"
done
if getent passwd "$app" >/dev/null || getent group "$app" >/dev/null; then fail "Account already exists"; fi
for unit in "$app.service" "$app.timer"; do
  [[ $(systemctl show -p LoadState --value "$unit") == not-found ]] || fail "Existing $unit"
done
v=$(git rev-parse HEAD)
git -C .. cat-file -e HEAD:public/index.html
useradd --system --user-group --home-dir "$base" --shell /usr/sbin/nologin "$app"
install -Dm755 update "$bin"
install -m644 "$app.service" "$app.timer" "$units/"
systemctl daemon-reload
install -d -o "$app" "$base" "$base/$v"
git -C .. archive HEAD:public | tar -x -C "$base/$v"
ln -s "$v" "$base/current"
test -s "$base/current/index.html"
rollback_site() {
  rm -f -- "$site"
  nginx -t && systemctl reload nginx
}
trap rollback_site EXIT
install -m644 "$host.conf" "$site"
nginx -t
systemctl reload nginx
ok=no
for attempt in 1 2 3 4 5; do
  sleep 1
  if curl --noproxy '*' -fsS --max-time 4 --resolve "$host:80:127.0.0.1" "http://$host/" | cmp -s - "$base/current/index.html"; then
    ok=yes
    break
  fi
done
[[ $ok == yes ]] || fail "Local site check failed"
systemctl enable --now "$app.timer"
systemctl is-active --quiet "$app.timer"
trap - EXIT
echo "OK $host HTTP + timer enabled: $(readlink "$base/current")"
