# 一叶文具 · Leaf Stationery

[打开演示商店](https://leaf-stationery-desk.avidacorn4.chatgpt.site)

一套中文文具商店的课程实验。顾客可以注册、登录、查询、查看详情、管理购物车、下单、模拟付款、确认收货、查看历史订单和通知。销售端可以维护商品、取消未付款订单、发货、查看商品销量和销售额、管理顾客及查看最近 500 条日志。请使用虚构数据。演示交易不收款，不提供实际配送。

## 选购与商品照片

首页展示三组实拍专题、分类入口和八款精选商品。全部商品页支持组合筛选，新品页按编号取最近上架的 12 款。商品卡可直接加购，详情可调整数量，访客点击加购后在登录成功时继续该操作。收藏只存在当前浏览器的 localStorage，访客与各账号分开保存。

布局参考 [Shopify Dawn 的精选系列](https://github.com/Shopify/dawn/blob/main/sections/featured-collection.liquid) 和 [Next.js Commerce 的商品页](https://github.com/vercel/commerce/blob/main/app/product/%5Bhandle%5D/page.tsx)，采用响应式网格与图文分栏，自行实现交互和配色。

商店有 32 款初始商品，覆盖纸本手账、书写工具、贴纸信笺、文具收纳、绘画材料、办公工具、数码配件和桌面生活。可组合使用分类、关键词、仅看有货和价格排序。管理端编辑时可以预览和更换商品照片。

照片来自 Pexels，原图和许可见 [摄影素材清单](PHOTOS.md)。本地和云端均从本站加载 WebP 图片。升级已有数据库时按目录版本追加 24 款新品，保留已有商品、库存、顾客与订单。

## 本地启动

使用 Node.js 24 和 npm，在本目录执行以下命令。

```sh
npm ci
npm start
```

浏览器打开 http://127.0.0.1:3180 。建议打开两个独立的浏览器会话分别扮演顾客和店长。默认口令只在本机回环地址、非生产环境且首次初始化数据库时生效。线上账号口令单独保存在实验报告。

| 本机角色 | 邮箱 | 本机初始口令 |
| --- | --- | --- |
| 顾客 | buyer@leaf.test | LeafBuyer!27 |
| 店长 | admin@leaf.test | LeafAdmin!27 |

在顾客端搜索“海岸”，点开详情后加购两本，提交模拟地点并付款。用店长账号在订单管理中确认发货，顾客刷新“我的订单”并确认收货。成交金额应为 52.00 元。退出账号后可以注册新顾客。

## 项目结构

| 文件 | 用途 |
| --- | --- |
| public/index.html、style.css | 页面入口、弹窗和移动端布局 |
| public/app.js、public/photos/ | 界面交互、筛选排序、表单、统计表和实拍照片 |
| schema.sql、catalog.sql、seed.json | 数据表、目录版本标记与 32 款初始商品 |
| api.mjs | 身份和角色校验、购物车、订单、库存、客户日志及销售统计 |
| server.mjs | 本地 HTTP 服务、SQLite 事务适配和 Nodemailer 投递 |
| build.mjs | 生成 Worker 入口、静态资源和 D1 迁移文件 |
| test/shop.test.mjs | 真实 HTTP 接口、并发、权限、持久化和邮件文件测试 |
| test/smtp.mjs | 本机 STARTTLS 收件测试与发信故障测试 |

价格按分存储。结算按数据库中的价格重算总额，订单明细保存商品快照。批处理会校验扣减库存、删除购物车行和修改订单状态的受影响行数，任一条件不成立就回滚。待付款订单取消时释放库存。报表只统计已经付款的订单，历史商品名按成交时的名称分组。

## 验证

```sh
npm test
node test/smtp.mjs
```

第一条命令使用临时数据库，不修改演示站。第二条命令需要支持 `-addext` 的 OpenSSL，必要时用 `OPENSSL` 环境变量指定可执行文件。测试启动临时 SMTP 服务器并仅在本机投递，预期三次返回 250。停止接收后再次付款，检查投递失败且订单仍为待发货。

## 配置与部署

- 本地默认数据目录为 `data/`，可用 `DATA_DIR` 改为持久化目录。`HOST` 与 `PORT` 控制监听地址。对外提供服务时需要 HTTPS 反向代理及独立的 `ADMIN_PASSWORD`、`BUYER_PASSWORD`。初次运行前设置，之后改变量不会覆盖已有账号。
- 未配置 SMTP 时，付款、发货和收货会在数据目录生成 MIME 邮件文件，订单页可查看通知。连接测试邮箱服务器时配置 `SMTP_HOST`、`SMTP_PORT`、`SMTP_USER`、`SMTP_PASS`、`SMTP_FROM`。465 使用隐式 TLS，其余端口要求 STARTTLS。不要提交口令、数据库或真实收货信息。
- 云端使用 Sites 的 Worker 和 D1。创建站点后，在本地 `.openai/hosting.json` 设置该站点的 `project_id`、`"d1":"DB"` 和 `"r2":null`。在托管环境中写入上述两个独立的初始口令。执行 `node build.mjs` 生成 `dist/server/index.js` 与 `dist/.openai/drizzle/` 下的两个 SQL 迁移文件。通过 Sites 发布构建产物并应用迁移，验证首页及 `/api/store`，再开放公开访问。云端与本机使用独立数据库。
- 云端缺省为站内预览。接入邮件网关需配置 `MAIL_URL`、`MAIL_TOKEN`、`MAIL_FROM`，网关应接受带 Bearer 认证的 HTTPS POST 和 JSON 字段 `from,to,subject,text`。仅在完成收件人验证、限流和服务授权后对外启用。课程站没有接入真实支付、外部投递或物流，未付款订单需要手动取消以释放库存。
