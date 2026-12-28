// 2026-12-28：通过已连接的 GitHub 仓库核验文件、Git blob 和行号；固定讲解快照，不依赖 main 漂移。
export const sourceCatalog = {
  "snapshots": {
    "core": {
      "repo": "coding-man-wang/weavefe",
      "ref": "b83c7ce1a16b65d820cbc437b2b5a3a465fdd685"
    },
    "studio": {
      "repo": "coding-man-wang/weavefe-studio",
      "ref": "3c71b2eeb5a3513c14150510324dcd4dbf091d3d"
    }
  },
  "sources": {
    "template": {
      "key": "core",
      "path": "packages/templates/src/index.ts",
      "label": "模块生成计划",
      "line": 64,
      "blobSha": "a4e770a440967fdd51ce7fcd0bd0230a0a1834b7"
    },
    "index": {
      "key": "core",
      "path": "packages/project-indexer/src/index.ts",
      "label": "源码事实索引",
      "line": 43,
      "blobSha": "c0cbdf3bbf5c40a8bc8ac79b08b51af77c9231ac"
    },
    "policy": {
      "key": "core",
      "path": "packages/policy-engine/src/index.ts",
      "label": "架构规则裁决",
      "line": 11,
      "blobSha": "7ee1b9c3cea6b5fa1e2f9239df7340c0c24a9306"
    },
    "contracts": {
      "key": "core",
      "path": "packages/component-registry/src/index.ts",
      "label": "组件契约校验",
      "line": 174,
      "blobSha": "df4da9759b98b3ceecbc14a7c46158f396a6a113"
    },
    "search": {
      "key": "core",
      "path": "packages/component-registry/src/index.ts",
      "label": "确定性组件检索",
      "line": 297,
      "blobSha": "df4da9759b98b3ceecbc14a7c46158f396a6a113"
    },
    "filter": {
      "key": "studio",
      "path": "packages/ui/src/FilterBar.vue",
      "label": "FilterBar 受控输入",
      "line": 2,
      "blobSha": "10608c2961bf3657c694a23ccd35f937c2b3e54b"
    },
    "workbench": {
      "key": "studio",
      "path": "apps/workbench/src/app/App.vue",
      "label": "工作台消费组件清单",
      "line": 4,
      "blobSha": "0482895d1dfe3aadde2c50d7abed2e7459d5039a"
    },
    "transport": {
      "key": "core",
      "path": "packages/agent-core/src/transport.ts",
      "label": "可靠 SSE 解码",
      "line": 29,
      "blobSha": "b0943cd175cb0a19d4e65aaac6e4b6d99ae9dcb6"
    },
    "reducer": {
      "key": "core",
      "path": "packages/agent-core/src/reducer.ts",
      "label": "确定性事件归约",
      "line": 33,
      "blobSha": "be755c560d5671f1ae911d29b477bf26869e341e"
    },
    "client": {
      "key": "core",
      "path": "packages/agent-core/src/client.ts",
      "label": "连接、游标、请求与审批",
      "line": 52,
      "blobSha": "92ae12b6caa13d6712e3a07725ebcea2dda5e40e"
    },
    "agentview": {
      "key": "studio",
      "path": "apps/agent-console/src/app/App.vue",
      "label": "实际 SDK 控制台",
      "line": 3,
      "blobSha": "0cc3901ff51cf12f5965e55137373dc98af393f8"
    },
    "impact": {
      "key": "core",
      "path": "packages/ci-engine/src/planner.ts",
      "label": "依赖影响传播",
      "line": 101,
      "blobSha": "c7e16bac04999f16202d4ba9797221b63011bb90"
    },
    "dag": {
      "key": "core",
      "path": "packages/ci-engine/src/runner.ts",
      "label": "有界并发任务调度",
      "line": 46,
      "blobSha": "818fef5c540b4a465d13e8ec2dccb7621c87e608"
    },
    "gate": {
      "key": "core",
      "path": "packages/ci-engine/src/runner.ts",
      "label": "重验任务与制品证据",
      "line": 128,
      "blobSha": "818fef5c540b4a465d13e8ec2dccb7621c87e608"
    },
    "pages": {
      "key": "studio",
      "path": "scripts/prepare-pages.mjs",
      "label": "Pages 同一制品组装",
      "line": 28,
      "blobSha": "64b34406cb0b88f9974688d4e4588b9c51ad73ae"
    },
    "workflow": {
      "key": "studio",
      "path": ".github/workflows/ci.yml",
      "label": "远程发布后摘要核验",
      "line": 155,
      "blobSha": "d19c96393826f28203d693686c1889c3e46288a3"
    },
    "bundle": {
      "key": "core",
      "path": "packages/quality-engine/src/bundle.ts",
      "label": "构建静态体积",
      "line": 7,
      "blobSha": "220bfd8a6e1c1ac2d30e01d2b714f7e367e6c4e1"
    },
    "browser": {
      "key": "core",
      "path": "packages/quality-engine/src/browser.ts",
      "label": "真实浏览器样本",
      "line": 30,
      "blobSha": "bd9376ebc2f25f953c2c7b41510f431c1b6c6a56"
    },
    "budgets": {
      "key": "core",
      "path": "packages/quality-engine/src/analyze.ts",
      "label": "预算与测量裁决",
      "line": 15,
      "blobSha": "9ce1f9ebf84f5fcd6ad382df47e39849dd20d8e9"
    },
    "projection": {
      "key": "studio",
      "path": "scripts/project-engineering-evidence.mjs",
      "label": "工程证据公开投影",
      "line": 35,
      "blobSha": "6daafc7be5fb737d15bc49028139690c487a6692"
    },
    "bench": {
      "key": "core",
      "path": "benchmark/src/suite.mjs",
      "label": "独立候选评估",
      "line": 82,
      "blobSha": "27b54951040e8cd783cebf7411a0ac0afc1457dc"
    },
    "oracle": {
      "key": "core",
      "path": "benchmark/cases/CASE-003.ts",
      "label": "多状态筛选业务断言",
      "line": 1,
      "blobSha": "248ed712de99717b0285dda3bb7d86bf8b63d580"
    },
    "archive": {
      "key": "studio",
      "path": "scripts/benchmark-evidence.mjs",
      "label": "本地原始记录导入",
      "line": 97,
      "blobSha": "bb30b375650824d1fbe5bf413fc98166c3e5ea8d"
    },
    "pairs": {
      "key": "studio",
      "path": "scripts/benchmark-evidence.mjs",
      "label": "配对统计与排除",
      "line": 154,
      "blobSha": "bb30b375650824d1fbe5bf413fc98166c3e5ea8d"
    }
  }
}
