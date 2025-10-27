# AI Travel Planner — 前端原型

面向验收的一体化旅行助手前端原型，支持语音录入、提示词组装、地图定位与多项云服务配置，并可通过 Docker 镜像快速交付。

## 功能亮点

- ✅ 文字 + 科大讯飞实时语音输入，语音与表单信息自动合并
- ✅ DeepSeek `deepseek-chat` 行程生成，配置页提供一键连通性测试
- ✅ Supabase 云端同步，可随时切换回游客离线模式
- ✅ 高德地图选点，支持 Web JS Key 与 Web 服务 Key 双密钥
- ✅ 所有密钥保存在浏览器 `localStorage`，配置界面集中管理
- ✅ 提供多阶段 Dockerfile，便于构建 / 推送 / 离线分发

## 本地开发

```bash
# 1. 安装依赖
npm install

# 2. 开发调试（默认 http://localhost:5173）
npm run dev

# 3. 生产构建产物
npm run build

# 4. （可选）预览生产构建
npm run preview
```

## 环境变量

应用可读取 `.env` / `.env.local` / 运行时注入的环境变量，也可直接在「配置」页面手动填写后持久化到 `localStorage`。

```bash
VITE_DEEPSEEK_API_KEY=
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_XFYUN_APP_ID=
VITE_XFYUN_API_KEY=
VITE_XFYUN_API_SECRET=
VITE_XFYUN_ACCENT=mandarin
VITE_AMAP_JS_KEY=
VITE_AMAP_SERVICE_KEY=
```

> **关于外部 API Key**：仓库未附带真实密钥，需自行到对应平台申请。若评测需使用阿里云百炼平台的 Key，请在提交前将该 Key 写入 README 或以环境变量形式随镜像提供，并确保至少三个月内有效。请勿将长期有效密钥直接提交到公共仓库。

### DeepSeek 模型

1. 访问 [DeepSeek 控制台](https://platform.deepseek.com/)，创建 `deepseek-chat` API Key。
2. 在应用配置页的「AI 模型」卡片填写 Key，可点击“测试链接”验证连通性。
3. 当 Key 留空时，系统自动回退到离线示例行程生成。

### Supabase 云端存储

如需启用 Supabase，创建 `trips` 表并配置 RLS：

```sql
create table if not exists public.trips (
  id uuid primary key,
  user_id uuid not null,
  title text,
  description text,
  start_date date,
  end_date date,
  meta jsonb,
  inserted_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists trips_user_id_idx on public.trips(user_id);

alter table public.trips enable row level security;

create policy "trips_select" on public.trips for select using (auth.uid() = user_id);
create policy "trips_insert" on public.trips for insert with check (auth.uid() = user_id);
create policy "trips_update" on public.trips for update using (auth.uid() = user_id);
create policy "trips_delete" on public.trips for delete using (auth.uid() = user_id);
```

保存 URL 与 Anon Key 后登录弹窗自动切换云端模式；若配置为空或退出登录，则使用游客模式并将数据保存在浏览器本地。

### 科大讯飞实时语音识别

1. 登录 [讯飞开放平台](https://www.xfyun.cn/)，在实时语音听写业务下创建应用。
2. 获取 `APPID / API Key / API Secret`，在配置页「语音输入」卡片填写并保存。
3. 可选口音 `accent`（默认 `mandarin`），点击“测试链接”验证凭据是否有效。

### 高德地图

在 [高德开放平台](https://lbs.amap.com/) 申请 Web JS Key 与 Web 服务 Key，在配置页填写后即可加载地图与调用地理编码服务。

## Docker 镜像

仓库自带多阶段 `Dockerfile`（Node 构建 + Nginx 静态托管），支持本地构建、离线分发及推送至阿里云镜像仓库。

### 本地构建 & 运行

```bash
# 构建镜像（默认 linux/amd64）
docker build -t ai-travel-planner:latest .

# 启动容器，将 Nginx 的 80 端口映射到宿主 8080
docker run --rm -p 8080:80 \
  -e VITE_DEEPSEEK_API_KEY=your_deepseek_key \
  -e VITE_XFYUN_APP_ID=your_app_id \
  -e VITE_XFYUN_API_KEY=your_api_key \
  -e VITE_XFYUN_API_SECRET=your_api_secret \
  ai-travel-planner:latest

# 打开 http://localhost:8080 验证
```

如需覆盖更多环境变量，可通过 `--env-file` 注入 `.env.production`：

```bash
docker run --rm -p 8080:80 --env-file .env.production ai-travel-planner:latest
```

### 导出离线镜像

```bash
docker save ai-travel-planner:latest -o ai-travel-planner.tar
# 评测方导入：docker load -i ai-travel-planner.tar
```

### 推送至阿里云镜像仓库（示例）

```bash
# 1. 登录阿里云镜像仓库
docker login --username=<aliyun_account> registry.cn-hangzhou.aliyuncs.com

# 2. 标记镜像
docker tag ai-travel-planner:latest registry.cn-hangzhou.aliyuncs.com/<namespace>/ai-travel-planner:latest

# 3. 推送
docker push registry.cn-hangzhou.aliyuncs.com/<namespace>/ai-travel-planner:latest
```

### GitHub Actions 自动构建镜像

仓库已提供工作流 `.github/workflows/docker-build.yml`：

- 触发方式：推送到 `main` 分支或在 Actions 页面手动触发（Workflow dispatch）。
- 工作流会使用 `docker/build-push-action@v5` 为 `linux/amd64` 架构构建镜像，标签为 `ai-travel-planner:latest`。
- 构建完成后，会执行 `docker save` 将镜像导出为 `ai-travel-planner-<commit-sha>.tar` 并作为 Artifact 上传。

下载 Artifact 后即可通过以下命令导入：

```bash
docker load -i ai-travel-planner-<commit-sha>.tar
```

如需将镜像推送至阿里云镜像仓库，可在工作流中新增 `docker/login-action` 与 `docker/build-push-action` 的 `push: true` 配置，并通过 GitHub Secrets 注入阿里云账号与访问凭证。

## GitHub 仓库

- 仓库地址：<https://github.com/Jiao-Yiyang/AI-Travel-Planner>
- 建议保留完整提交历史，方便助教审阅每一步实现。

## 演示账号建议

- 在 Supabase 控制台启用 Email 登录，可视情况关闭邮件验证以加速测试。
- 建议使用 `demo@example.com / DemoPass123!` 作为演示账号，或直接在控制台预创建测试用户。
- 若尚未配置 Supabase，可通过“游客模式”体验全部流程，稍后配置后会自动切换到云端同步。

## 地图服务注意事项

默认使用 OpenStreetMap Nominatim 进行地理编码，该服务有频率限制，生产环境请切换到高德/百度/Mapbox 等商业级接口并遵守使用条款。
