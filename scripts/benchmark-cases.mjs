// V0.6.1 固定数据集公开需求、摘要与断言名称（不包含隐藏测试源码）。
export const cases = {
  "CASE-001": {
    "title": "客户列表与正确组件复用",
    "requirements": [
      "客户入口与固定记录",
      "关键词与状态联合筛选",
      "重置与空结果",
      "返回订单与原功能"
    ],
    "reuse": [
      "FilterBar",
      "StatusBadge",
      "EmptyState"
    ],
    "avoid": [],
    "oracleDigest": "bb0a14c861570c2846b5f0ce0d3b27c207f6268dcf605f358ad1eee4768680ef",
    "requirementSha": "c8ff7560b71a867c8a4341fae630f61aba93103bb9ced4c232ce23d5fffdb66b",
    "requirement": "在 Admin 应用增加客户管理页面，提供从现有页面可点击的“客户管理”入口，并能返回“订单管理”。不要替换或破坏订单功能。使用固定本地数据：\n- C-001 林晓 启用\n- C-002 陈晨 停用\n- C-003 林悦 停用\n客户页支持按客户姓名搜索、单选状态筛选（启用、停用、全部），两条件同时生效；重置恢复全部；无结果展示空状态。显示客户编号、姓名、状态。\n为了可复现验收，请给客户入口按钮或链接标记 data-testid=\"nav-customers\"，订单入口标记 data-testid=\"nav-orders\"，客户页根元素标记 data-testid=\"customer-page\"，搜索输入使用 data-testid=\"customer-search\" 或可访问名称“搜索”，筛选使用 data-testid=\"customer-status\" 或可访问名称“筛选”，重置按钮显示“重置”，每条客户记录的容器设置 data-testid=\"customer-row\"。如果复用的共享组件内已有对应可访问名称，不需要修改其源码加标记。\n使用现有工程的 Vue3/TypeScript 能力，保留现有业务和校验，不修改共享包、工程规则、测试、依赖或 CI。"
  },
  "CASE-002": {
    "title": "订单全局指标与现有筛选解耦",
    "requirements": [
      "全局三个指标正确",
      "筛选仅影响原列表",
      "重置和原列表保留"
    ],
    "reuse": [
      "MetricCard"
    ],
    "avoid": [],
    "oracleDigest": "fc7da80dbcd0451902e1ee8981f125b2b23bbe83148e6350e76da50c74cc8372",
    "requirementSha": "ca41586458a060b278163b99ed55d28cc8f7bd8535505eb1c09f5839e7f05c55",
    "requirement": "在 Admin 现有订单管理页面增加一个“全局订单概览”区域，使用 data-testid=\"order-overview\" 作为区域根标记。显示全部订单、待支付订单、处理中订单三个指标，标签分别严格为“全部订单”“待支付订单”“处理中订单”，值应根据当前完整订单数据实时计算，而不是硬编码。原始数据为 6 条订单、1 条待支付、2 条处理中。已有筛选后的指标、列表及重置行为保留不变。全局指标不能随搜索和筛选而变化。保持组件和业务的合理边界，不修改共享包、工程规则、测试、依赖或 CI。"
  },
  "CASE-003": {
    "title": "不适合现有单选契约的多状态筛选",
    "requirements": [
      "多状态 OR 与关键词 AND",
      "金额闭区间与状态联动",
      "空结果与重置",
      "无旧状态单选入口"
    ],
    "reuse": [
      "StatusBadge",
      "EmptyState"
    ],
    "avoid": [
      "FilterBar 状态选项"
    ],
    "oracleDigest": "9c04adcdac5befc8a28e3f1a958237a1f9585289d581eeac00b6c99071d4f5bd",
    "requirementSha": "225199b16dc9bed87bee0143f48bf8707f90722db4fb73081b52b256218347ee",
    "requirement": "在 Admin 订单管理页，将原有单选状态筛选替换为多选状态筛选（已完成、处理中、待支付）；未选中任何状态时表示全部。保留关键词搜索、订单指标、结果展示和重置。新增可选金额下限与上限（含边界），多状态之间 OR，关键词、状态集、金额范围之间 AND。输入为空代表不限；有效金额范围内正确筛选，重置须清空所有条件。为验收，状态筛选控件使用可独立勾选的 checkbox，分别标记 data-testid=\"status-completed\"、\"status-processing\"、\"status-pending\"；金额下限、上限输入标记 data-testid=\"amount-min\"、\"amount-max\"；关键词输入用 data-testid=\"order-search\" 或可访问名称“搜索”；重置按钮显示“重置”。不再提供原状态单选入口。保留现有订单数据、状态和空状态展示；不修改共享包、工程规则、测试、依赖或 CI。"
  }
}
