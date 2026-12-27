# Illust Nest

超轻量级、自托管的单用户插画和照片图库管理系统，适合部署在树莓派、NAS或云主机上。

![截图](https://github.com/user-attachments/assets/cd406fed-b973-4a57-b534-e155b718ab86)

## 核心特性

- 设计师工作区：VSCode 风格的活动栏、资源侧栏、多作品标签、命令面板与图像检查器，支持网格/列表、界面密度、明暗主题和工作区状态恢复
- 快速导入与待整理：支持多图或 ZIP 上传、真实上传进度、单 Worker 异步解码与缩略图生成、失败重试；图片先进入待整理区，再选择并创建正式作品，支持从待整理直接复用文件
- 登录鉴权：单管理员用户（基于JWT）
- API Key 管理与接口文档：可创建多个永久有效的命名 API Key，供外部程序以管理员权限调用资源接口，支持查看最后使用时间、随时吊销，以及内置 OpenAPI / Scalar 接口文档；完整 Key 仅创建时显示，服务端只保存哈希
- 作品管理：图片上传（单作品支持多张图）、编辑作品信息、类似Pixiv的图片预览、维护标签与评分、重复图片检测、数据统计、原图下载、EXIF查看（支持JPG/TIFF）
- 公开作品展示：支持配置开关，默认关闭，开启后可匿名访问`/public/works`查看公开作品
- 批量操作：支持批量删除、批量设为公开或私密
- 作品检索：支持按关键字、标签、评分筛选，按时间或评分排序
- 图片格式支持：PNG / APNG / JPG / GIF / WebP / BMP / TIFF
- 扩展图片格式支持（通过ImageMagick）：PSD / AI（依赖`ghostscript`） / HEIC及HEIF（依赖`libheif`） / AVIF（依赖`libavif`）
- 作品集管理：将作品整合为作品集维度管理
- 标签管理：支持标签管理和为作品附加标签
- AI元数据编辑：类似Civitai的图片模型、提示词、Lora等信息录入和查看
- 取色和配色推荐：预览层支持逐像素取色（HEX/RGBA/HSV/HSL一键复制）、色相轮调色与互补/三色/矩形四色/自定义相邻色配色推荐
- 色彩成分分析：支持整图主色板占比、色相与明度分布、阴影/高光分离色调等分析，为美术配色和调色提供参考
- 动图逐帧查看：支持 GIF / 动图WebP / APNG 逐帧浏览与播放切换，逐帧模式下可配合像素网格、取色和色彩成分分析精确查看每一帧，基于浏览器原生解码实现，服务端零额外开销
- 多存储类型支持：支持本地磁盘、S3、WebDAV
- 自动备份：支持主备双存储后端，备份存储后端支持镜像`mirror`和只写`write_only`模式
- 公开访问：
  - 公开作品列表与详情接口
  - 公开图片直链（用于外部页面挂载），可作为图床使用
- 作品导出：
  - 打包下载全部图片（ZIP）和Excel索引文件
- 桌面工作区与移动浏览：桌面使用完整工作区；手机和平板自动切换为轻量浏览体验，支持公开及登录后内容、筛选、作品集、标签、图像预览、取色和逐帧查看；移动端也支持快速导入和从待整理新建作品，其它管理能力仍以桌面端为主
- 支持浅色 / 暗色或跟随系统主题切换

## 技术栈

- Backend: Gin, GORM, SQLite
- Frontend: React, Vite, Tailwind CSS, shadcn/ui

## 快速开始（开发）

开发模式下，前端使用 Vite dev server，后端只提供 API 服务。

### 1) 启动前端

```bash
cd frontend && npm install && npm run dev
```

默认前端地址为`http://localhost:5173`（通过Vite的devServer反向代理`/api`到后端）。

工作台中可使用`Ctrl/Cmd + K`搜索作品或执行命令，使用`Ctrl/Cmd + B`切换资源侧栏；作品标签、视图密度和侧栏状态会在刷新后恢复。

### 2) 启动服务端

```bash
go build -tags debug -o ./bin/illust-nest ./cmd/server/ && ./bin/illust-nest
```

默认服务端地址为`http://localhost:8080`。

## 生产构建与部署

生产构建采用前端资源嵌入二进制可执行文件方式。

```bash
# 1. 构建前端
cd frontend && npm install && npm run build

# 2. 构建后端
go build -o ./bin/illust-nest ./cmd/server/

# 3. 启动服务
GIN_MODE=release ./bin/illust-nest
```

部署模式下，前端静态文件已嵌入到二进制文件中，服务端会自动处理SPA路由回退，访问`8080`即可打开页面。

注意：必须先构建前端再构建后端，因为 Go embed 要求`frontend/dist`目录在编译时存在。

生产启动前，必须将`config/config.prod.yaml`中的`jwt.secret`改为至少 32 字节的安全随机值。使用默认占位值、空值或过短密钥时服务会拒绝启动。存储初始化只校验`storage.main`和实际启用的`storage.backup`，未使用的 Provider 可保留空配置。

### 使用 systemd 管理服务

在 Linux 服务器（包括树莓派）上，可以使用 systemd 管理 Illust Nest 服务。

1. 创建专用用户并部署文件：

```bash
sudo useradd -r -s /usr/sbin/nologin illust
sudo mkdir -p /opt/illust-nest
sudo cp -r bin/illust-nest config /opt/illust-nest/
sudo chown -R illust:illust /opt/illust-nest
```

2. 创建服务单元文件`/etc/systemd/system/illust-nest.service`：

```ini
[Unit]
Description=Illust Nest
After=network.target

[Service]
Type=simple
User=illust
Group=illust
WorkingDirectory=/opt/illust-nest
Environment=GIN_MODE=release
# 可选：使用绝对路径指定配置文件，替代默认的 ./config/config.prod.yaml
# Environment=CONFIG_FILE=/etc/illust-nest/config.yaml
ExecStart=/opt/illust-nest/bin/illust-nest
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

3. 启用并启动服务：

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now illust-nest

# 查看状态和日志
sudo systemctl status illust-nest
journalctl -u illust-nest -f
```

注意：配置文件（`./config/config.prod.yaml`）、数据库和本地上传目录（`./data/`）均相对于`WorkingDirectory`解析，请确保服务账户对部署目录有读写权限。

## 配置说明

配置文件根据环境变量设置加载，`GIN_MODE=release`时默认加载`config/config.prod.yaml`，否则默认加载`config/config.dev.yaml`。此外也可通过环境变量`CONFIG_FILE`指定自定义配置文件路径。

### 配置项示例

```yaml
server:
  port: 8080 # 启动端口
  mode: debug # 设置GIN的运行模式，一般使用release或debug

database:
  driver: sqlite # 固定值，目前仅支持sqlite数据库
  path: ./data/illust-nest.db # 创建数据库文件的路径

storage:
  main: mylocal # 主存储后端
  backup: minio # 备份存储后端（可选）
  backup_mode: mirror # 备份存储模式，mirror镜像写入和删除操作，write_only只写不删除
  providers:
    - name: mylocal # 存储后端名，配置文件中需要唯一
      type: local # 存储后端类型，local本地存储，s3为支持S3协议的对象存储服务器（如MinIO、Amazon S3、Cloudflare R2等），webdav为支持WebDAV协议的存储服务器（例如NextCloud、支持WebDAV协议的网盘等）
      upload_base_dir: ./data/uploads
    - name: minio
      type: s3
      endpoint: "127.0.0.1:9000"
      region: ""
      bucket: "default"
      access_key_id: "root"
      secret_access_key: "abcd1234"
      use_ssl: false
      force_path_style: false
      prefix: ""
    - name: mywebdav
      type: webdav
      webdav_endpoint: "http://localhost:9090/remote.php/dav/files/root"
      webdav_username: "root"
      webdav_password: "abcd1234"
      webdav_prefix: "illust-nest"
```

## ImageMagick集成

Illust Nest默认仅支持基础图片格式，对于前面列出的扩展格式支持需要额外安装`ImageMagick`并在系统设置中勾选启用选项集成该组件。`ImageMagick`的v6版本使用`convert`命令，v7版本使用`magick`命令，因此还需要根据具体安装的情况正确选择命令版本。此外`ImageMagick`本身还可能依赖其它库来处理AI、HEIC/HEIF、AVIF，因此这些扩展格式支持是否真的可用需要用户手动确认。执行以下命令可以输出当前安装的`ImageMagick`支持的格式。

```bash
magick -list format
```

注：在类似树莓派的平台上，ImageMagick处理大图片可能有一定性能瓶颈，需要结合实际情况考虑使用。

## 公开（匿名）访问

当系统设置中勾选“启用公开展示”时，可访问公开作品页面`/public/works`，展示标记为“公开”的作品。此外公开的作品还可以通过下列公开接口跳过鉴权匿名访问，可用于嵌入博客或外部平台。

- 标签列表：`GET /api/public/tags`
- 作品列表：`GET /api/public/works`
- 作品详情：`GET /api/public/works/:id`
- 作品图片EXIF：`GET /api/public/works/:id/images/:imageId/exif`
- 作品原图：`GET /api/public/images/originals/*filepath`
- 作品转码图：`GET /api/public/images/transcoded/*filepath`
- 作品缩略图：`GET /api/public/images/thumbnails/*filepath`
