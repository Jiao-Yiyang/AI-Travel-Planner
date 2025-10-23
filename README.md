# AI Travel Planner — 前端原型

这是一个最小的前端原型，用于作业提交前端部分。功能：

- 语音与文字输入（使用浏览器 Web Speech API）
- 简单的示例行程生成（本地 mock）
- 地图占位（后续接入 Leaflet）

运行：

1. 安装依赖

```bash
npm install
```

2. 开发模式

```bash
npm run dev
```

3. 构建

```bash
npm run build
```

## DeepSeek 模型配置

应用现在默认对接 [DeepSeek](https://platform.deepseek.com/) 的 `deepseek-chat` 模型来生成行程。首次使用前请完成以下步骤：

1. 注册或登录 DeepSeek 平台，在控制台生成 **API Key**。
2. 启动前端后，进入导航栏中的「配置」页面，在 **DeepSeek 配置** 卡片里填写该 API Key。
3. 点击“保存配置”，如需验证可按下“测试链接”按钮进行连通性检查。
4. 如果留空或清除 API Key，系统会回退到离线示例模式，生成的行程仅供参考。

## Supabase 登录与行程存储

项目支持可选的 Supabase 云端存储，用于同步用户登录与行程数据。配置流程如下：

1. 在 Supabase 控制台创建项目，并在数据库中新建表 `trips`：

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

	create policy "trips_select" on public.trips
	  for select using (auth.uid() = user_id);

	create policy "trips_insert" on public.trips
	  for insert with check (auth.uid() = user_id);

	create policy "trips_update" on public.trips
	  for update using (auth.uid() = user_id);

	create policy "trips_delete" on public.trips
	  for delete using (auth.uid() = user_id);
	```

2. （可选）若希望默认启用某个 Supabase 项目，可在仓库根目录创建 `.env.local`（或 `.env`），写入：

	```bash
	VITE_SUPABASE_URL=你的-supabase-url
	VITE_SUPABASE_ANON_KEY=你的-supabase-anon-key
	```

3. 启动应用后，在导航中的「配置」页面下填写 Supabase URL 与 Anon Key，并可通过“测试链接”验证连通性。保存成功后，登录弹窗会启用云端账号模式。

4. 登录弹窗同时提供明显的“游客模式”入口。游客模式下：

	- 行程数据仅保存在浏览器 `localStorage` 中；
	- 可随时在配置页填入 Supabase 信息并保存，应用会在下一次登录自动同步云端行程。

5. 如果留空 Supabase 配置并保存，系统会退回游客模式，所有账号操作与云端同步将暂时禁用。

### 测试账号与演示数据

- 在 Supabase 控制台的 **Authentication → Providers** 中启用 Email 登录方式，并在 **Authentication → Policies** 里根据需要关闭“Email Confirm”以便快速测试。
- 启动应用后，通过导航右上角的“登录 / 注册”按钮进入弹窗，在上方切换到“注册”标签，使用演示邮箱（例如 `demo@example.com`）与测试密码（例如 `DemoPass123!`）即可创建测试账号。
- 也可以直接在 Supabase 控制台的 **Authentication → Users** 页面手动创建账户，再用“登录”标签输入对应邮箱与密码进行验证。
- 若暂时不想配置 Supabase，可随时使用游客模式体验全部前端流程；待配置好 Supabase 后重新登录即可把游客期间的计划同步到云端。

### 模式切换说明

- **Supabase 模式**：在配置页保存合法的 URL 与 Anon Key，并成功登录 Supabase 账户后，行程 CRUD 操作将全部落到云端 `trips` 表。
- **游客模式**：Supabase 配置为空或当前未登录云端账号时，所有行程操作使用本地存储；可随时通过登录弹窗的“游客模式”进入。

注意：地图功能使用 Leaflet（`react-leaflet`）与 OpenStreetMap 的 Nominatim 服务做地理编码，开发时请确保联网。Nominatim 有使用限制，生产请使用带密钥的地理编码服务（高德/百度/Mapbox 等）。

Docker 镜像（示例）：

```bash
# 构建镜像
docker build -t ai-travel-planner-frontend:latest .

# 运行镜像
docker run -p 4173:4173 ai-travel-planner-frontend:latest
```
