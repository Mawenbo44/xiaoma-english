#!/bin/bash
# Run as root from a trusted, pinned release on Ubuntu 22.04 or later.
set -Eeuo pipefail
umask 022
cd "$(dirname "$0")/.."
[[ $EUID == 0 ]]
host=ma.humulong.cn
site=/etc/nginx/sites-enabled/zzzz-$host
base=/opt/xiaoma-api
config=/etc/xiaoma-api
unit=/etc/systemd/system/xiaoma-api.service
snippet=/etc/nginx/snippets/xiaoma-api.conf
include="include $snippet;"
fail(){ echo "$*" >&2; exit 1; }
nginx -t
[[ -f $site && ! -L $site ]] || fail "Unexpected nginx site"
grep -Fq 'server_name ma.humulong.cn;' "$site" || fail "Unexpected server"
[[ $(grep -Fc 'root /var/lib/xiaoma-english/current;' "$site") == 1 ]] || fail "Unexpected nginx root"
if ! grep -Fq "$include" "$site"; then
  if grep -Eq 'location .*\/api' "$site"; then fail "Existing API location"; fi
fi
exec 9>/run/xiaoma-api-install.lock
flock -n 9 || fail "Installation already running"
if ! systemctl is-active --quiet xiaoma-api; then
  [[ -z $(ss -H -ltn 'sport = :18763') ]] || fail "Port 18763 busy"
fi
install -d -m700 "$config"
if [[ ! -s $config/service.env ]]; then
  [[ -t 0 ]] || fail "Missing saved key. Configure locally in an interactive terminal."
  read -rsp 'DeepSeek API key (hidden): ' secret </dev/tty
  echo
  [[ $secret =~ ^sk-[a-zA-Z0-9_-]{16,}$ ]] || fail "Invalid key format"
  (umask 077; printf 'DATABASE_URL=postgresql:///xiaoma_api\nDEEPSEEK_API_KEY=%s\n' "$secret" >"$config/service.env")
  unset secret
fi
export DEBIAN_FRONTEND=noninteractive
if ! python3 -c 'import venv, ensurepip' 2>/dev/null || ! command -v psql >/dev/null || ! systemctl cat postgresql.service >/dev/null 2>&1; then
  apt-get update
  apt-get install -y python3-venv postgresql
fi
systemctl start postgresql
if ! id xiaoma_api >/dev/null 2>&1; then
  useradd --system --user-group --no-create-home --shell /usr/sbin/nologin xiaoma_api
fi
# Service accounts cannot enter the root-only checkout under /tmp.
run_db(){ (cd / && runuser "$@"); }
sql(){ run_db -u postgres -- psql -XAt -v ON_ERROR_STOP=1 -c "$1"; }
if [[ $(sql "SELECT 1 FROM pg_roles WHERE rolname='xiaoma_api'") != 1 ]]; then
  run_db -u postgres -- createuser --no-superuser --no-createdb --no-createrole xiaoma_api
fi
[[ $(sql "SELECT 1 FROM pg_roles WHERE rolname='xiaoma_api' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole") == 1 ]]
if [[ $(sql "SELECT 1 FROM pg_database WHERE datname='xiaoma_api'") != 1 ]]; then
  run_db -u postgres -- createdb -O xiaoma_api xiaoma_api
fi
run_db -u xiaoma_api -- psql -XAt -d xiaoma_api -c 'select 1'
install -d -m755 "$base"
release=$(mktemp -d "$base/release.XXXXXXXX")
chmod 755 "$release"
mkdir "$release"/{api,public}
install -m644 api/*.py "$release/api/"
python3 -m venv "$release/venv"
py="$release/venv/bin/python"
if [[ $("$py" -c 'import sys,platform; print(sys.implementation.cache_tag, platform.machine())') == "cpython-310 x86_64" ]]; then
  # Locked wheels for the production host. Verify every mirror against PyPI hashes.
  installed=no
  for index in https://mirrors.aliyun.com/pypi/simple https://pypi.tuna.tsinghua.edu.cn/simple https://pypi.org/simple; do
    if "$py" -m pip --disable-pip-version-check install --timeout 40 --retries 1 --index-url "$index" --require-hashes --only-binary=:all: -r deploy/ubuntu22-amd64.lock; then
      installed=yes
      break
    fi
  done
  [[ $installed == yes ]] || fail "Wheel download failed"
  "$py" -m pip check
else
  "$py" -m pip install --index-url https://pypi.org/simple --only-binary=:all: -r api/requirements.txt
fi
(cd "$release" && venv/bin/python -c 'import api.main')
backup=$(mktemp -d "$config/backup.XXXXXXXX")
cp "$site" "$backup/site"
old=$(readlink "$base/current" || true)
for file in "$unit" "$snippet"; do
  if [[ -f $file ]]; then cp "$file" "$backup/"; fi
done
rollback(){
  trap - EXIT
  set +e
  cp "$backup/site" "$site"
  systemctl stop xiaoma-api
  if [[ -z $old ]]; then systemctl disable xiaoma-api; fi
  for file in "$unit" "$snippet"; do
    if [[ -f $backup/${file##*/} ]]; then cp "$backup/${file##*/}" "$file"; else rm -f "$file"; fi
  done
  systemctl daemon-reload
  if [[ -n $old ]]; then ln -sfnT "$old" "$base/current"; systemctl restart xiaoma-api; else unlink "$base/current"; fi
  nginx -t && systemctl reload nginx
  echo "Deployment failed. Backup: $backup" >&2
}
trap rollback EXIT
ln -sfnT "$release" "$base/current"
install -m644 deploy/xiaoma-api.service "$unit"
systemctl daemon-reload
systemctl restart xiaoma-api
curl --noproxy '*' -fsS --retry 6 --retry-connrefused --retry-delay 2 http://127.0.0.1:18763/api/usage
install -m644 deploy/xiaoma-api.conf "$snippet"
if ! grep -Fq "$include" "$site"; then
  sed -i "\|root /var/lib/xiaoma-english/current;|a\    $include" "$site"
fi
nginx -t
systemctl reload nginx
curl --noproxy '*' --resolve "$host:443:127.0.0.1" -fsS --retry 3 --retry-all-errors "https://$host/api/usage" | python3 -c 'import json,sys; d=json.load(sys.stdin); assert d["cap"]==150 and d["budget"]==3000000'
systemctl enable xiaoma-api
trap - EXIT
echo "OK $host API. Backup: $backup"
