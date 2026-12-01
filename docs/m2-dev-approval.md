# M2 DEV 资源与权限确认清单

状态：**待确认，未执行**。本次仅编写源代码、离线测试和 PR；未创建 Azure/Entra/SharePoint 资源、未授予权限、未启动部署或登录。以下只申请 DEV；PROD、M3 及后续权限另行确认。

| 项目 | 需要确认的内容 | 范围与影响 |
| --- | --- | --- |
| 独立业务应用 | `email-templates` 的 DEV Linux Python 3.12 Flex Consumption Function App、应用计划和 system-assigned managed identity | 使用平台现有 DEV 资源组/网络/监控/密钥库/宿主存储；实际名称按现有命名规则生成，部署后记录；不复用其他 app 的业务身份 |
| 平台登录身份 | 新 app 的单租户 Web/Easy Auth 注册、企业应用、单独的 Easy Auth user-assigned identity 与 federated credential | 遵循平台标准，不给 Outlook 客户端放密钥；Easy Auth 身份不承担业务 Graph 授权 |
| 平台默认委派授权，需特别决定 | 现有完整 identity onboarding 自动请求并同意 `Sites.ReadWrite.All` 及 OpenID 登录 scope | **这是登录应用的委派权限，范围很大，M2 本身不读写 SharePoint。** 请确认接受平台标准，或先要求为新 app 单独设计无 SharePoint 委派授权的登录配置。当前代码未修改其他 app 的标准，也未运行该流程；此项未决定前不能直接初始化身份 |
| 自有 API scope | 在该 Web/API 注册暴露 `api://<API client ID>/Templates.Access`，使用 v2 access token，批准指定 Outlook SPA 调用 | API 同时核实 tenant、issuer、audience、scope 和调用方 client ID；不请求邮箱 Graph 权限 |
| Outlook 客户端注册 | 单独的单租户 SPA，NAA redirect 为 `brk-multihub://<批准的插件域名及端口>` | DEV 可先使用现有 `localhost:3000`；只填正式确认后的实际 client ID |
| 可选 Dialog 回退 | 是否启用；若启用，批准同域 HTTPS `dialog-signin.html` SPA redirect | 显式点击登录；不支持安全 origin 消息的客户端拒绝回退；实际兼容性仍需测试 |
| 插件 HTTPS 托管及来源 | 先用现有 localhost，或批准独立静态资产托管方案；确认精确 HTTPS origin | 管理端仍由 Function App 同域提供。新增托管服务需再次列出实际资源；不默认创建 SWA/Storage/CDN。没有通配符；保持现有网络及 SCM 限制 |
| CORS 和登录回跳信任 | 仅这个 app 的 `additionalFrontendOrigins`；确认批准的插件 origin | 保留 Function App 自己的真实 HTTPS 域名；额外来源同时影响 CORS、Easy Auth redirect/POST 检查。DEV localhost 不带入 PROD |
| 应用管理员及试点人员 | 创建/指定本应用 GlobalAdmins 安全组及负责人；试点团队复用已批准的独立 Leader/Editor/Member 组，或由管理员另行确认创建三个 DEV 测试组 | 这是应用内管理员，不是 Entra 租户 Global Administrator；组 ID 和成员均由你确认。直接用户成员生效，不支持嵌套组；M2 的运行身份没有建组/改组权限 |
| 目录只读应用权限 | 仅新 Function App **system-assigned MI** 的 Graph `User.Read.All`、`GroupMember.Read.All` | 用于核实员工启用状态/内部身份及组直接成员；这些是租户范围读取权限，代码只访问受保护配置中登记的组。需 Entra/Security 批准残余范围风险；不给平台公共身份授权 |
| 宿主运行授权 | 现有平台自动分配的新 app 部署容器/host metadata、监控、必要现有密钥引用等运行角色 | 使用平台既有受限宿主模式，不额外创建业务队列、业务容器或给其他 app 扩权；由操作者审核实际部署清单 |
| 执行方式 | 合并经过审核的 PR 后，由你/管理员手动运行平台 DEV onboarding/deployment | 代码合并本身不等于批准部署。本仓库规则要求管理员自行登录和执行管理操作；代理不发起 `az login` 或代运行授权脚本 |

本次不申请：`Group.Create`、`GroupMember.ReadWrite.All`、`Sites.Selected`、站点授权、SharePoint Lists、业务 Queue/Blob、团队自动创建、PROD 发布。它们属于后续 M3/M4 清单。

确认时请给出：① 是否接受现有平台的 `Sites.ReadWrite.All` 委派登录标准；② DEV 使用 localhost 还是已批准的资产域名，是否启用 Dialog；③ 应用管理员组/负责人及试点人员；④ 是否批准上述专用 MI 的两项只读目录权限。尚未创建的注册/资源 ID 由批准后的管理员流程产生，不要求你凭空提供。

完成这些审批和管理员执行后，再验证真实 Outlook 与管理端的 G1 登录关卡。当前本地通过结果不能当作真实租户验收。
