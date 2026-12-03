from pathlib import Path
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts"
OUT.mkdir(exist_ok=True)

NAVY = "183B31"
PALE = "EEF4F0"
GRAY = "D9D9D9"
BLACK = RGBColor(0, 0, 0)


def set_font(run, name="Microsoft YaHei", size=10.5, bold=False, color=BLACK):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color


def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def borders(table):
    tbl_pr = table._tbl.tblPr
    node = tbl_pr.find(qn("w:tblBorders"))
    if node is None:
        node = OxmlElement("w:tblBorders")
        tbl_pr.append(node)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = OxmlElement(f"w:{edge}")
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "4")
        element.set(qn("w:color"), GRAY)
        node.append(element)


def repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    flag = OxmlElement("w:tblHeader")
    flag.set(qn("w:val"), "true")
    tr_pr.append(flag)


def set_cell(cell, text, bold=False, white=False, align=WD_ALIGN_PARAGRAPH.LEFT):
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    cell.margin_top = Cm(0.16)
    cell.margin_bottom = Cm(0.16)
    cell.margin_left = Cm(0.18)
    cell.margin_right = Cm(0.18)
    p = cell.paragraphs[0]
    p.alignment = align
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.15
    r = p.add_run(str(text))
    set_font(r, size=9.2, bold=bold, color=RGBColor(255, 255, 255) if white else BLACK)


def add_table(doc, headers, rows, widths=None):
    table = doc.add_table(rows=1, cols=len(headers))
    table.autofit = False
    borders(table)
    repeat_header(table.rows[0])
    for i, header in enumerate(headers):
        shade(table.rows[0].cells[i], NAVY)
        set_cell(table.rows[0].cells[i], header, bold=True, white=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    for row_index, row in enumerate(rows):
        cells = table.add_row().cells
        for i, value in enumerate(row):
            if row_index % 2:
                shade(cells[i], PALE)
            alignment = WD_ALIGN_PARAGRAPH.CENTER if len(str(value)) < 16 and i == 0 else WD_ALIGN_PARAGRAPH.LEFT
            set_cell(cells[i], value, align=alignment)
    if widths:
        for row in table.rows:
            for index, width in enumerate(widths):
                row.cells[index].width = Cm(width)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)
    return table


def setup_document(title, subtitle):
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Cm(2.1)
    section.bottom_margin = Cm(1.8)
    section.left_margin = Cm(2.25)
    section.right_margin = Cm(2.25)
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Microsoft YaHei"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = BLACK
    normal.paragraph_format.line_spacing = 1.45
    normal.paragraph_format.space_after = Pt(7)
    for name, size, before, after in (("Title", 25, 0, 16), ("Heading 1", 17, 16, 8), ("Heading 2", 13, 12, 6), ("Heading 3", 11, 9, 4)):
        style = styles[name]
        style.font.name = "Microsoft YaHei"
        style._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = BLACK
        style.paragraph_format.space_before = Pt(before)
        style.paragraph_format.space_after = Pt(after)
        style.paragraph_format.keep_with_next = True
        p_pr = style._element.get_or_add_pPr()
        border = p_pr.find(qn("w:pBdr"))
        if border is not None:
            p_pr.remove(border)
    p = doc.add_paragraph(style="Title")
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    set_font(p.add_run(title), size=25, bold=True)
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(22)
    set_font(p.add_run(subtitle), size=11, color=RGBColor(82, 96, 88))
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = footer.add_run("一起聊项目文档  ")
    set_font(r, size=8, color=RGBColor(120, 128, 123))
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    footer._p.append(fld)
    return doc


def h(doc, text, level=1):
    doc.add_heading(text, level=level)


def p(doc, text, bold_lead=None):
    text = text.replace("`", "")
    paragraph = doc.add_paragraph()
    if bold_lead and text.startswith(bold_lead):
        set_font(paragraph.add_run(bold_lead), bold=True)
        set_font(paragraph.add_run(text[len(bold_lead):]))
    else:
        set_font(paragraph.add_run(text))
    return paragraph


def bullets(doc, items):
    for item in items:
        paragraph = doc.add_paragraph(style="List Bullet")
        paragraph.paragraph_format.space_after = Pt(4)
        set_font(paragraph.add_run(item))


def numbers(doc, items):
    for index, item in enumerate(items, start=1):
        paragraph = doc.add_paragraph()
        paragraph.paragraph_format.left_indent = Cm(0.75)
        paragraph.paragraph_format.first_line_indent = Cm(-0.55)
        paragraph.paragraph_format.space_after = Pt(4)
        set_font(paragraph.add_run(f"{index}.  {item}"))


def code(doc, text):
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.left_indent = Cm(0.6)
    paragraph.paragraph_format.right_indent = Cm(0.6)
    paragraph.paragraph_format.space_before = Pt(3)
    paragraph.paragraph_format.space_after = Pt(8)
    for line in text.splitlines():
        run = paragraph.add_run(line + "\n")
        set_font(run, name="Consolas", size=8.5, color=RGBColor(35, 45, 40))


def save(doc, filename):
    path = OUT / filename
    doc.save(path)
    return path


def build_stack_doc():
    doc = setup_document("一起聊项目技术栈说明", "面向学习和求职展示的技术选型  版本日期 2026年9月16日")
    p(doc, "本项目已经形成可在本机运行的账号制 IM 主链路。Next.js 同时承载页面和业务 API，Better Auth 管理登录会话，Prisma 访问 PostgreSQL。OpenIM、外部 AI 和 Sentry 保持可选，因此缺少 Docker、独立 PostgreSQL、OpenIM 服务或云密钥时，核心功能仍可验证。")
    h(doc, "技术栈总览")
    add_table(doc, ["层次", "技术", "项目中的职责", "验证状态"], [
        ["前端", "React 19 和 TypeScript", "状态、表单、轮询、消息列表和响应式交互", "已构建验证"],
        ["全栈框架", "Next.js 16 App Router", "页面、Route Handler、构建和安全响应头", "已构建验证"],
        ["认证", "Better Auth 1.7", "邮箱注册、登录、会话、改密和设备撤销", "真实 HTTP 验证"],
        ["数据访问", "Prisma 7 和 PrismaPg", "类型安全查询、事务、唯一约束和迁移", "本地 schema 验证"],
        ["数据库", "PostgreSQL 协议和 PGlite", "账号、关系、会话、消息、收藏和审计", "本机降级已验证"],
        ["输入验证", "Zod 4", "请求结构、长度、枚举和错误信息", "单元测试已验证"],
        ["实时边界", "OpenIM WASM SDK", "未来负责长连接、同步和多端投递", "资源已准备 待服务联调"],
        ["AI", "OpenAI 兼容接口加本地规则", "对话摘要和无密钥降级", "本地降级已验证"],
        ["质量", "Vitest TypeScript Next Build Playwright", "规则测试、类型检查、生产构建和浏览器用例", "6项单测和2项E2E通过"],
        ["可观测性", "Pino 和 Sentry", "结构化日志和可选异常上报", "日志可用 Sentry待配置"],
    ], [2.0, 3.1, 7.5, 3.1])
    h(doc, "Next.js 和 React")
    p(doc, "项目使用 App Router。`app/page.tsx` 是服务端页面入口，交互集中在带有 use client 指令的组件中。`app/api/auth` 暴露 Better Auth 处理器，`app/api/chat/[...path]` 使用 Web Request 和 Response API 处理业务资源。该结构适合个人全栈项目：一个仓库即可展示页面、API、鉴权和数据库协作。")
    bullets(doc, [
        "服务端模块不进入浏览器包，数据库和密钥只在 Route Handler 使用。",
        "客户端通过统一 request 函数调用业务 API，并设置超时和 no store。",
        "消息每两秒、会话每三秒轮询，作为无外部服务时的可运行通道。",
        "普通 CSS 实现桌面三栏和移动端底部导航，没有依赖大型 UI 组件库。",
    ])
    h(doc, "认证与权限")
    p(doc, "Better Auth 负责证明用户身份，业务代码再判断用户能访问哪些资源。所有聊天接口先调用 requireUser；会话操作继续调用 membership。群组管理使用 OWNER、ADMIN 和 MEMBER 三种角色。")
    add_table(doc, ["保护点", "实现", "目的"], [
        ["登录会话", "服务端读取 Better Auth cookie", "客户端不能伪造 userId"],
        ["来源检查", "写请求 Origin 必须等于 BETTER_AUTH_URL", "降低跨站请求风险"],
        ["请求大小", "JSON 请求体最多 16 KB", "避免无边界读取"],
        ["输入结构", "Zod 校验 UUID 长度 枚举", "拒绝无效业务数据"],
        ["资源权限", "成员关系和角色逐项检查", "防止越权读取和管理"],
        ["频率限制", "用户级一分钟内存计数", "本地演示抑制突发滥用"],
    ], [3.0, 6.0, 6.7])
    h(doc, "Prisma 和 PostgreSQL")
    p(doc, "Prisma schema 同时服务 Better Auth 表和聊天业务表。组合主键表达成员关系和收藏关系；唯一索引保证邮箱、好友对、私聊对和消息幂等键不会重复。发送消息时，保存消息与更新会话时间位于同一事务。")
    p(doc, "本机没有独立 PostgreSQL 或 Docker 时，PGlite socket server 在 127.0.0.1 端口 5433 提供 PostgreSQL 协议。`npm run db:init` 使用 prisma db push 初始化本地 schema。标准 PostgreSQL 部署应使用仓库中的初始迁移和 prisma migrate deploy。PGlite 不完整支持 migrate dev 所需的 shadow database，这项限制已经在运行说明中明确标出。")
    h(doc, "消息业务设计")
    add_table(doc, ["能力", "实现要点"], [
        ["幂等发送", "客户端生成 clientId 数据库唯一约束拦截重复写入 冲突返回409"],
        ["历史分页", "按 createdAt 和 id 稳定倒序读取 每页50条"],
        ["已读位置", "记录实际展示的最后一条消息时间 避免误标记新消息"],
        ["编辑撤回", "只有发送者可在两分钟内操作 撤回使用软删除"],
        ["引用", "后端确认引用消息属于同一会话"],
        ["收藏", "收藏归属于当前用户 且读取时再次检查会话访问权"],
    ], [3.2, 12.5])
    h(doc, "OpenIM 接入边界")
    p(doc, "OpenIM npm 包、openIM.wasm、sql-wasm.wasm 和 wasm_exec.js 已放入项目。页面可以检查 API 地址、WebSocket 地址、服务端凭据和静态资源是否就绪。当前没有真实 OpenIM 服务，因此没有伪造 token 或长连接验证结果。")
    numbers(doc, [
        "后端使用 OPENIM_ADMIN_ID 和 OPENIM_SECRET 同步业务用户到 OpenIM。",
        "后端为当前登录用户签发短期 token，绝不向浏览器返回服务端 secret。",
        "浏览器使用 WASM SDK、用户 ID、token、API 地址和 WebSocket 地址登录。",
        "SDK 事件替代轮询，数据库继续保存产品权限、好友关系、收藏和摘要。",
    ])
    h(doc, "AI 摘要边界")
    p(doc, "`lib/ai-summary.ts` 提供单一适配层。只有 AI_API_URL、AI_API_KEY 和 AI_MODEL 同时存在时才调用外部 OpenAI 兼容接口。接口超时、HTTP 错误、空响应或 JSON 字段不完整时，系统自动返回本地规则摘要，并在界面明确说明降级原因。")
    p(doc, "本地摘要统计参与者和消息数，提取高频词，并列出最近六条要点。它用于无密钥演示和故障降级，不冒充大模型推理。外部模型提示要求只基于聊天记录生成 JSON，后端还会限制输入为最近 120 条消息。")
    h(doc, "测试与可观测性")
    add_table(doc, ["检查", "结果", "覆盖范围"], [
        ["TypeScript", "通过", "组件 API Prisma 生成类型"],
        ["Vitest", "6项通过", "权限 撤回 输入 幂等键 AI降级"],
        ["Next build", "通过", "生产编译 类型 页面生成"],
        ["真实 HTTP 冒烟", "通过", "双账号 注册 好友 私聊 消息 摘要"],
        ["Playwright E2E", "通过", "系统Chrome完成认证页和双账号私聊流程"],
        ["外部集成", "待配置", "OpenIM 外部AI Sentry 标准PostgreSQL部署"],
    ], [3.0, 2.6, 10.1])
    h(doc, "求职展示建议")
    bullets(doc, [
        "演示两种浏览器上下文完成好友申请、私聊、群管理和消息撤回。",
        "解释为什么鉴权不能只看登录状态，还必须检查会话成员和角色。",
        "展示 clientId 唯一约束如何解决网络重试导致的重复消息。",
        "主动区分已验证的数据库轮询与待 OpenIM 服务验证的实时通道。",
        "说明 PGlite 是本地学习降级，正式部署使用标准 PostgreSQL 和迁移。",
    ])
    return save(doc, "一起聊项目技术栈说明.docx")


def build_guide_doc():
    doc = setup_document("一起聊完整项目讲解", "从本机运行到代码阅读和面试表达  版本日期 2026年9月16日")
    p(doc, "这份文档以当前代码为准，帮助学习者启动项目、理解数据和请求如何流动、验证主要功能，并在面试中清楚说明设计取舍。核心账号制 IM 已在本机完成真实 HTTP 验证；OpenIM、外部 AI、Sentry 和正式部署仍需要对应服务或密钥。")
    h(doc, "项目现状")
    add_table(doc, ["范围", "当前状态", "说明"], [
        ["账号与会话", "已完成", "注册 登录 退出 改密 设备会话"],
        ["好友和群组", "已完成", "申请 审批 私聊 群角色 成员管理"],
        ["消息", "已完成", "发送 分页 搜索 引用 编辑 撤回 已读 收藏"],
        ["AI摘要", "可运行", "无密钥用本地规则 有兼容接口时调用模型"],
        ["OpenIM", "边界完成", "SDK资源与状态检查完成 真实服务联调待配置"],
        ["数据库", "本地已验证", "PGlite加Prisma db push 标准PostgreSQL迁移待部署"],
        ["质量检查", "已通过", "TypeScript 6项单测 构建 HTTP冒烟 2项E2E"],
    ], [3.0, 3.1, 9.5])
    h(doc, "第一次运行")
    p(doc, "项目要求 Node.js 24 或更高版本。首次执行 setup 会在缺少 `.env` 时生成配置，并复制 OpenIM WASM 静态资源；它不会覆盖已有密钥。")
    code(doc, "npm install\nnpm run setup")
    p(doc, "开发时保留两个终端。第一个终端提供 PostgreSQL 协议，第二个终端初始化 schema 并启动 Next.js。")
    code(doc, "# 终端一\nnpm run db:local\n\n# 终端二\nnpm run db:init\nnpm run dev")
    p(doc, "浏览器打开 http://127.0.0.1:3000。建议用普通窗口和无痕窗口各注册一个测试账号。不要使用真实敏感邮箱和密码。")
    h(doc, "目录阅读地图")
    add_table(doc, ["路径", "职责", "建议阅读重点"], [
        ["app", "页面 API 全局样式", "Route Handler 和服务端客户端边界"],
        ["components", "认证 聊天 设置 OpenIM界面", "状态 轮询 表单和交互"],
        ["lib", "认证 数据库 HTTP 验证 AI", "可复用后端规则"],
        ["prisma", "schema和初始迁移", "关系 唯一约束 级联删除"],
        ["tests", "领域规则测试", "权限和降级行为如何断言"],
        ["scripts", "初始化和文档生成", "可重复的本地准备过程"],
        ["legacy", "旧模拟演示", "不参与当前应用运行"],
    ], [3.2, 5.2, 7.2])
    h(doc, "登录请求")
    p(doc, "`AuthScreen` 调用 Better Auth 浏览器客户端。注册和登录请求进入 `/api/auth/[...all]`，Better Auth 使用 Prisma adapter 读写 User、Account 和 Session。成功后浏览器获得 HttpOnly 会话 cookie，后续业务请求不在 JSON 中传 userId。")
    p(doc, "`requireUser` 在服务器读取 cookie。攻击者即使修改页面 JavaScript，也无法让后端把请求当成另一个用户。业务接口随后检查资源权限，这一步不能省略。")
    h(doc, "好友和私聊")
    numbers(doc, [
        "用户输入至少两个字符，后端按昵称或完整邮箱搜索其他用户。",
        "发送申请时，pairKey 将两个用户 ID 排序后拼接，唯一索引防止双向重复申请。",
        "只有接收方可以接受或拒绝 PENDING 申请。",
        "创建私聊前，后端确认好友状态为 ACCEPTED。",
        "directKey 同样由两个用户 ID 生成，upsert 保证重复点击不会创建多个私聊。",
    ])
    h(doc, "群组权限")
    add_table(doc, ["操作", "群主", "管理员", "成员"], [
        ["修改群名和公告", "允许", "允许", "拒绝"],
        ["邀请已通过好友", "允许", "允许", "拒绝"],
        ["设置管理员", "允许", "拒绝", "拒绝"],
        ["移除普通成员", "允许", "允许", "拒绝"],
        ["移除管理员", "允许", "拒绝", "拒绝"],
        ["退出群组", "通过解散", "允许", "允许"],
        ["解散群组", "允许", "拒绝", "拒绝"],
    ], [4.5, 3.7, 3.7, 3.7])
    p(doc, "群解散与审计日志写入放在同一事务。成员变更也写入 AuditLog。当前审计查询只展示当前用户作为操作人的记录，适合学习版；正式管理后台还需要更细的审计查看权限。")
    h(doc, "发送一条消息")
    numbers(doc, [
        "浏览器生成 UUID clientId，并保留在 pending 引用中，失败重试不会换 ID。",
        "Route Handler 验证登录、成员关系、正文长度和可选引用消息。",
        "后端先检查同一发送者和 clientId 是否存在；相同数据直接返回。",
        "事务保存消息，并更新 Conversation.updatedAt 让会话排序前移。",
        "另一个客户端下一次轮询读取消息，并用最后展示消息更新 lastReadAt。",
    ])
    p(doc, "如果同一 clientId 携带不同正文、引用或会话，后端返回 409。这比无条件忽略重复请求更安全，因为它能暴露客户端 ID 被错误复用的问题。")
    h(doc, "消息阅读和操作")
    p(doc, "消息按 createdAt 和 id 组合排序，避免同一毫秒写入时顺序不稳定。读取最近 50 条后反转为从旧到新的显示顺序。`before` 指定上一页起点；搜索只匹配未撤回消息，并且搜索结果不会推进已读位置。")
    bullets(doc, [
        "编辑和撤回只允许发送者在创建后两分钟内执行。",
        "撤回把正文清空并写 deletedAt，同时删除相关收藏。",
        "引用消息必须属于同一会话；被引用消息撤回后仍显示撤回提示。",
        "收藏列表再次检查用户仍是会话成员，离开会话后不能通过收藏越权读取。",
        "未读数按 lastReadAt 之后且发送者不是自己的消息计算。",
    ])
    h(doc, "AI 摘要")
    p(doc, "会话成员点击 AI 摘要后，后端读取最近 200 条未撤回消息。没有完整的外部模型配置时，本地算法统计消息数、参与者、高频词和最近要点。界面明确显示本地规则摘要，避免把降级结果误认为模型生成。")
    p(doc, "配置外部接口后，后端只发送最近 120 条压缩后的记录，要求 JSON 输出。20 秒超时、HTTP 错误或字段不完整都会回退。本项目没有在浏览器存储 AI_API_KEY。生产环境还应加入内容脱敏、租户策略、费用限额和摘要持久化。")
    h(doc, "OpenIM 接入计划")
    p(doc, "当前页面中的 OpenIM 模块是可执行的接入检查，不是虚假的在线状态。它确认环境变量和三个 WASM 资源是否齐全，但在没有服务器时不会尝试 SDK 登录。")
    add_table(doc, ["阶段", "后端工作", "客户端工作", "验收"], [
        ["用户同步", "创建或更新OpenIM用户", "无", "业务用户与IM用户ID一致"],
        ["令牌签发", "用服务端secret签短期token", "只接收当前用户token", "浏览器无secret"],
        ["SDK初始化", "提供可用地址", "加载WASM并登录", "连接状态和错误可见"],
        ["消息切换", "保留业务权限接口", "用SDK收发替代轮询", "多端与离线同步通过"],
        ["故障策略", "记录指标和失败", "断线重连或提示降级", "故障不丢业务权限"],
    ], [2.4, 5.3, 5.3, 3.0])
    h(doc, "安全设计")
    add_table(doc, ["风险", "当前措施", "上线前补充"], [
        ["伪造身份", "服务端从会话确定用户", "邮箱验证 MFA 风险登录"],
        ["越权访问", "成员关系和角色检查", "系统化集成测试 权限审计"],
        ["跨站写入", "严格Origin检查", "反向代理可信来源配置"],
        ["超大请求", "16KB JSON上限", "网关级限制"],
        ["重复消息", "组合唯一索引和冲突检查", "OpenIM clientMsgID映射"],
        ["滥用请求", "单进程内存限流", "Redis分布式限流"],
        ["密钥泄露", "服务端环境变量 不使用NEXT_PUBLIC", "密钥管理和轮换"],
    ], [3.0, 6.4, 6.4])
    h(doc, "测试和排错")
    code(doc, "npm run typecheck\nnpm test\nnpm run build\n# 或一次执行\nnpm run check\n# 本机 Chrome 端到端测试\nnpm run test:e2e")
    add_table(doc, ["现象", "优先检查"], [
        ["页面提示数据库不可用", "确认 db:local 终端仍运行 5433端口未占用 DATABASE_URL一致"],
        ["写请求返回403", "BETTER_AUTH_URL必须与浏览器地址完全一致 包括主机和端口"],
        ["注册后仍未登录", "检查cookie 域名 不要混用localhost和127.0.0.1"],
        ["OpenIM显示等待配置", "这是正常降级 检查服务地址 凭据和WASM资源"],
        ["AI显示本地规则摘要", "未配置三项AI变量或外部接口失败"],
        ["migrate dev关闭连接", "PGlite不支持完整shadow database 本地使用db:init"],
    ], [5.0, 10.8])
    h(doc, "本机验证记录")
    p(doc, "2026年9月16日完成以下检查：Prisma schema 生成并推送到 PGlite；TypeScript 无错误；Vitest 1 个测试文件中的 6 项断言全部通过；Next.js 生产构建通过；两个随机测试账号通过真实 HTTP 完成注册、好友接受、私聊创建、消息发送和本地摘要。")
    p(doc, "Playwright 已复用系统 Chrome 验证认证页面，并通过两个隔离浏览器会话完成注册、好友申请与接受、私聊创建、消息发送和接收。没有完成且不应声称完成的项目包括：OpenIM 真实服务器登录和长连接、外部 AI 提供商响应、Sentry 远端事件、标准 PostgreSQL 的 migrate deploy、公网反向代理和生产部署。")
    h(doc, "面试讲解提纲")
    numbers(doc, [
        "先说明项目解决什么问题，并演示双账号好友和聊天主链路。",
        "用认证与授权的区别解释为什么每个会话接口都检查 membership。",
        "用 clientId 唯一索引和事务解释消息幂等与一致性。",
        "用 Member 表解释多对多关系如何承载角色和用户级会话设置。",
        "说明轮询是本地可运行降级，OpenIM 是已设计但待外部服务验证的边界。",
        "展示测试和构建结果，同时主动说明 PGlite 与生产 PostgreSQL 的差异。",
    ])
    h(doc, "后续开发顺序")
    roadmap = p(doc, "1 标准 PostgreSQL 迁移和 API 集成测试；2 OpenIM 用户同步、短期 token 与 SDK 桥接；3 群管理、越权、分页和并发幂等测试；4 图片文件消息、通知、在线与投递状态；5 AI 摘要持久化、来源引用、审计和费用限制；6 反向代理、HTTPS、Redis、Sentry 与备份恢复演练。")
    roadmap.paragraph_format.line_spacing = 1.15
    roadmap.paragraph_format.space_after = Pt(2)
    for run in roadmap.runs:
        set_font(run, size=9.5)
    return save(doc, "一起聊完整项目讲解.docx")


if __name__ == "__main__":
    print(build_stack_doc())
    print(build_guide_doc())
