# 小马学英语

目标域名为 `ma.humulong.cn`。当前 `public/` 只包含静态占位页。

## 更新方式

在服务器启用定时器后，服务器每隔约两分钟从 GitHub 拉取一次 `main`，只发布 `public/`。公开仓库无需访问令牌。脚本不执行仓库中的代码，更新失败时保留当前版本。修改部署脚本或服务配置后需由管理员审核并重新安装。

## 首次配置

以下示例适用于已有 Nginx、systemd、Git、tar 和 flock 的 Linux 服务器。先核对目标实例、现有虚拟主机、配置目录和 80/443 端口。若使用面板管理网站，请在面板内单独添加站点，避免覆盖其他配置。

在仓库根目录以管理员身份执行以下命令。首次安装前确认同名用户、服务和部署目录没有其他用途。

```sh
set -e
useradd --system --home-dir /var/lib/xiaoma-english --shell /usr/sbin/nologin xiaoma-english
install -Dm755 deploy/update /usr/local/libexec/xiaoma-english-update
install -m644 deploy/xiaoma-english.service deploy/xiaoma-english.timer /etc/systemd/system/
systemctl daemon-reload
systemctl start xiaoma-english.service
test -s /var/lib/xiaoma-english/current/index.html
systemctl enable --now xiaoma-english.timer
```

将 `deploy/ma.humulong.cn.conf` 作为独立站点配置加入 Nginx 已启用的 HTTP 配置目录。面板建站时网站根目录为 `/var/lib/xiaoma-english/current`。确认不会改变原有默认站点。验证配置后再平滑加载。

```sh
nginx -t && systemctl reload nginx
curl -fsS --resolve ma.humulong.cn:80:127.0.0.1 http://ma.humulong.cn/
```

确认返回“小马学英语”后，在百度云 DNS 的 humulong.cn 下为 ma 添加 A 记录，指向已确认的服务器公网 IPv4 地址。为该主机名配置受信任的 HTTPS 证书及自动续期，验证 HTTPS 后再启用跳转。

## 检查与回退

使用 `journalctl -u xiaoma-english.service -n 30` 查看日志，使用 `readlink /var/lib/xiaoma-english/current` 查看已发布的提交。需要回退时，在 GitHub 上撤销有问题的提交并合入 main，再执行 `systemctl start xiaoma-english.service`。
