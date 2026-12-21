# 学习记录与云备份

首次使用无需登录。浏览器在本地保留学习进度、模拟考试、收藏、已掌握题目、词汇记录和个人设置。清除站点数据或更换设备之前，建议从账号窗口导出 JSON 文件。文件包含学习数据，请妥善保管。

选择导入文件后，页面先检查数据格式和题目 ID，再让用户确认是否替换本机记录。单个导入文件上限为 12 MiB。浏览器可用的存储容量另有限制。

## 启用账号和手动云备份

此功能可选。缺少任何一项服务端配置时，账号窗口仅提供本地文件导入和导出。部署需使用能运行 Next.js Node.js 路由的服务，例如 Vercel。

1. 在 Cloudflare 控制台新建 D1 数据库，推荐名称为 `toeic-practice`。打开该数据库的 Console，执行 [初始化 SQL](../migrations/0001-cloud-backup.sql)。也可在已登录的 Wrangler 环境运行以下命令。

   ```sh
   npx wrangler d1 execute toeic-practice --remote --file=migrations/0001-cloud-backup.sql
   ```

2. 为目标 Cloudflare 账号创建带 D1 编辑权限的 API 令牌，仅授权必要的账号。将下表三项添加到 Vercel 项目的服务端环境变量或本地 `.env.local`。不要添加 `NEXT_PUBLIC_` 前缀，也不要将值写入代码、截图或版本库。

   | 环境变量 | 内容 |
   | --- | --- |
   | `TOEIC_CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账号 ID |
   | `TOEIC_CLOUDFLARE_D1_DATABASE_ID` | 新数据库的 UUID |
   | `TOEIC_CLOUDFLARE_D1_API_TOKEN` | 上一步创建的令牌 |

3. 重启开发服务器或重新部署。使用 HTTPS 打开生产站点。打开账号窗口，注册测试账号，上传一份记录，再从另一浏览器登录并验证导入。账号为 3–32 位英文字母、数字或下划线，统一转成小写。密码为 8–128 位。目前未提供自助重置密码功能。

## 数据与权限

- 站点使用独立的 `toeic_cloud_*` 数据表和 `toeic-cloud-session` Cookie。原 JLPT 账号及备份保持独立。
- 账号使用随机盐和 scrypt 保存密码验证值。HttpOnly 会话 Cookie 有效期为 30 天，数据库仅保存会话令牌的摘要。退出时当前会话失效，本地数据仍会保留。共享设备上请留意本地记录可见性。
- 每个账号保存一份最新的完整学习数据，云端上限为 1 MiB。上传须确认替换，导入也须确认替换。两端不会自动同步或合并。若另一设备已先更新备份，服务器拒绝旧版本写入。请先导出本机 JSON，再决定采用哪一份数据。
- 备份 JSON 存在 D1，数据库管理员可读。通过账号登录不会改变本地记录。数据库访问权限须妥善管理。
- 注册和登录包含账号与来源 IP 限流。部署在 Vercel 时读取平台提供的 IP 标头。在自有反向代理后部署时，只有确认代理已覆盖外部传入的 `X-Forwarded-For` 后，才可开启 `TRUST_PROXY_IP_HEADERS=true`。未识别 IP 时请求共用限额。

## 离线验证

使用 Node.js 24 执行 `node --experimental-strip-types --test tests/cloud.test.mjs`。测试在内存 SQLite 数据库执行实际迁移和查询，模拟 D1 HTTP 响应，不使用部署密钥或访问生产数据。
