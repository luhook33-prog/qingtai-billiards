# 青台好友房 · 0.11

## 当前状态

好友房服务已部署至 Render Free，健康检查正常。

- 游戏入口：https://luhook33-prog.github.io/qingtai-billiards/
- 房间服务：https://qingtai-friend-rooms.onrender.com
- WebSocket：`wss://qingtai-friend-rooms.onrender.com/rooms`

首次唤醒可能需要约一分钟，客户端允许等待 90 秒。服务重启或重新部署可能清空房间；无需付费，未购买付费资源。

## 重新部署到其他 Render 账号

[从 GitHub 仓库部署](https://render.com/deploy?repo=https://github.com/luhook33-prog/qingtai-billiards)

1. 登录自己的 Render 账号，通过上述入口创建 Blueprint，来源选择仓库的 `main` 分支。
2. 仓库已提供 `render.yaml`：Node 服务，构建 `npm ci --prefix server --omit=dev`，启动 `node server/index.cjs`，健康检查 `/health`。配置选择 Free；平台如提示费用，不要直接切换付费方案。
3. 等待部署成功，取得 `https://你的服务.onrender.com`。直接打开这个地址也可玩游戏，房间服务会自动连接到本站。
4. 把服务地址发给开发助手；将仓库根目录 `online-config.js` 中空字符串改为 `wss://你的服务.onrender.com/rooms` 并发布后，原来的 GitHub Pages 地址也能使用好友房。
5. 用两个不同浏览器分别创建、加入房间，验证出杆、自由球、刷新恢复及断线重连。最后再用两台手机和不同网络实测。

第一次只需平台账号授权，不需要把密码或访问令牌发到聊天里。

Free 服务适合先试用：休眠/冷启动可能延迟连接，临时磁盘可能在服务重启或重新部署后被清空，因此不能承诺长期保留房间。需要稳定运营时，改用有持久磁盘的服务或自己的云服务器。没有购买付费资源。

## 自有服务器部署

Node.js 22 或以上，在项目根目录执行：

```sh
npm ci --prefix server --omit=dev
node server/index.cjs
```

默认端口 `8787`，浏览器访问 `http://localhost:8787/` 即可用两个浏览器测试。公网需要使用 HTTPS/WSS 反向代理，并支持 `/rooms` WebSocket Upgrade。

环境变量：

| 变量 | 用途 |
| --- | --- |
| `PORT` | HTTP 与 WebSocket 监听端口，默认 8787 |
| `DATA_DIR` | 房间数据目录，默认 `server/data`；生产环境应放在持久卷 |
| `ALLOWED_ORIGINS` | 逗号分隔的允许前端来源；默认含 GitHub Pages 和本地开发页面 |

只运行一个服务实例。当前房间在单实例内管理，不支持多实例负载均衡。服务器只公开游戏运行文件和 `/health`，不会通过 HTTP 暴露房间数据或会话凭据。不要把 `server/data`、`.env` 或 `node_modules` 提交到仓库。

## 使用方式

- 顶部“好友房”→创建房间→复制邀请链接，或把 6 位房间号告诉朋友。
- 好友打开同一个站点，输入房间号加入。双方在房间窗口点击 × 后开始操作球桌。
- 只有当前玩家能出杆。球局结果由服务器计算；客户端不能提交自定的比分或落点。
- 当前杆结束后断线会暂停下一杆。原标签页刷新、返回页面会自动恢复座位；会话保存在浏览器标签页中。关闭标签页、清理浏览器数据后，不保证恢复。
- 房间最多两人，离线座位仍保留，不能被第三人顶替。24 小时无游戏操作的房间会过期。
- 对局结束后，双方都点击“再来一局”才会重新摆台。
- 联机不允许重练、撤销或切换练习球形。结束房间后恢复进入前的单机球局。
- 联机沿用现有练习版规则与瞄准辅助，没有随机匹配、聊天和观战功能。

## 验证

```sh
node tests/rooms.test.cjs
node tests/online-browser.test.cjs <playwright模块路径> [游戏网址]
```

自动测试覆盖：席位与回合权限、无效参数、重复出杆、版本过期、自由球位置、同一份结算、击球中持久化恢复、重连、双方同意重开、退出恢复单机。两浏览器测试需要先启动 `node server/index.cjs`。
