// GENERATED FILE — DO NOT EDIT BY HAND.
//
// Source of truth: sdkwork-models `models/<vendor>/<region>/vendor.json`
//   protocolBaseUrls -> regions[<region>].protocols[<formProtocolCode>]
//   nativeApiBaseUrl -> regions[<region>].nativeBaseUrl
//   websiteUrl / docsUrl -> regions[<region>].websiteUrl / docsUrl
//
// Regenerate with: node scripts/generate-enterprise-admin-vendor-catalog.mjs --write
// Verify with:     node scripts/generate-enterprise-admin-vendor-catalog.mjs --check

import type { EnterpriseAdminVendorCatalogMatrix } from './enterpriseAdminVendorCatalog.types.ts';

export const ENTERPRISE_ADMIN_VENDOR_CATALOG_MATRIX: EnterpriseAdminVendorCatalogMatrix = {
  "alibaba": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://dashscope.aliyuncs.com/compatible-mode/v1",
          "openai_responses": "https://dashscope.aliyuncs.com/compatible-mode/v1",
          "anthropic_messages": "https://dashscope.aliyuncs.com/apps/anthropic"
        },
        "websiteUrl": "https://www.aliyun.com",
        "docsUrl": "https://help.aliyun.com/zh/model-studio/choose-a-model"
      },
      "global": {
        "protocols": {
          "openai_chat_completions": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
          "openai_responses": "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
          "anthropic_messages": "https://dashscope-intl.aliyuncs.com/apps/anthropic"
        },
        "websiteUrl": "https://www.alibabacloud.com",
        "docsUrl": "https://www.qwencloud.com/models/qwen3.7-max"
      }
    }
  },
  "anthropic": {
    "regions": {
      "global": {
        "protocols": {
          "anthropic_messages": "https://api.anthropic.com"
        },
        "websiteUrl": "https://www.anthropic.com",
        "docsUrl": "https://docs.anthropic.com/en/docs/about-claude/models/overview"
      }
    }
  },
  "baidu": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://qianfan.baidubce.com/v2",
          "anthropic_messages": "https://qianfan.baidubce.com/anthropic"
        },
        "websiteUrl": "https://cloud.baidu.com",
        "docsUrl": "https://cloud.baidu.com/doc/WENXINWORKSHOP/index.html"
      }
    }
  },
  "black_forest_labs": {
    "regions": {
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.bfl.ai/v1",
        "websiteUrl": "https://blackforestlabs.ai",
        "docsUrl": "https://docs.bfl.ai"
      }
    }
  },
  "bytedance": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://ark.cn-beijing.volces.com/api/v3",
          "openai_responses": "https://ark.cn-beijing.volces.com/api/v3",
          "anthropic_messages": "https://ark.cn-beijing.volces.com/api/compatible"
        },
        "websiteUrl": "https://www.volcengine.com",
        "docsUrl": "https://www.volcengine.com/docs/82379"
      },
      "global": {
        "protocols": {
          "openai_chat_completions": "https://ark.ap-southeast.bytepluses.com/api/v3",
          "openai_responses": "https://ark.ap-southeast.bytepluses.com/api/v3",
          "anthropic_messages": "https://ark.ap-southeast.bytepluses.com/api/compatible"
        },
        "websiteUrl": "https://seed.bytedance.com",
        "docsUrl": "https://seed.bytedance.com/en/seed2"
      }
    }
  },
  "deepseek": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://api.deepseek.com/v1",
          "openai_responses": "https://api.deepseek.com",
          "anthropic_messages": "https://api.deepseek.com/anthropic"
        },
        "websiteUrl": "https://www.deepseek.com",
        "docsUrl": "https://api-docs.deepseek.com/zh-cn/quick_start/pricing"
      },
      "global": {
        "protocols": {
          "openai_chat_completions": "https://api.deepseek.com/v1",
          "openai_responses": "https://api.deepseek.com",
          "anthropic_messages": "https://api.deepseek.com/anthropic"
        },
        "websiteUrl": "https://www.deepseek.com",
        "docsUrl": "https://api-docs.deepseek.com"
      }
    }
  },
  "elevenlabs": {
    "regions": {
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.elevenlabs.io/v1",
        "websiteUrl": "https://elevenlabs.io",
        "docsUrl": "https://elevenlabs.io/docs/models"
      }
    }
  },
  "google": {
    "regions": {
      "global": {
        "protocols": {
          "openai_chat_completions": "https://generativelanguage.googleapis.com/v1beta/openai"
        },
        "websiteUrl": "https://ai.google.dev",
        "docsUrl": "https://ai.google.dev/gemini-api/docs/models"
      }
    }
  },
  "kuaishou": {
    "regions": {
      "cn": {
        "protocols": {},
        "nativeBaseUrl": "https://api-beijing.klingai.com",
        "websiteUrl": "https://klingai.kuaishou.com",
        "docsUrl": "https://app.klingai.com/cn/dev/document-api/"
      },
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api-singapore.klingai.com",
        "websiteUrl": "https://klingai.com",
        "docsUrl": "https://app.klingai.com/global/dev/document-api"
      }
    }
  },
  "luma_ai": {
    "regions": {
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.lumalabs.ai/dream-machine/v1",
        "websiteUrl": "https://lumalabs.ai",
        "docsUrl": "https://docs.lumalabs.ai/"
      }
    }
  },
  "meituan": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://api.longcat.chat/openai/v1",
          "anthropic_messages": "https://api.longcat.chat/anthropic"
        },
        "websiteUrl": "https://longcat.chat",
        "docsUrl": "https://longcat.chat/platform/docs/zh/"
      }
    }
  },
  "minimax": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://api.minimax.cn/v1",
          "anthropic_messages": "https://api.minimax.cn/anthropic"
        },
        "websiteUrl": "https://www.minimaxi.com",
        "docsUrl": "https://platform.minimaxi.com/docs"
      },
      "global": {
        "protocols": {
          "openai_chat_completions": "https://api.minimax.io/v1",
          "anthropic_messages": "https://api.minimax.io/anthropic"
        },
        "websiteUrl": "https://www.minimax.io",
        "docsUrl": "https://platform.minimax.io/docs"
      }
    }
  },
  "moonshot": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://api.moonshot.cn/v1",
          "anthropic_messages": "https://api.moonshot.cn/anthropic"
        },
        "websiteUrl": "https://www.moonshot.cn",
        "docsUrl": "https://platform.kimi.com/"
      },
      "global": {
        "protocols": {
          "openai_chat_completions": "https://api.moonshot.ai/v1",
          "anthropic_messages": "https://api.moonshot.ai/anthropic"
        },
        "websiteUrl": "https://www.kimi.com",
        "docsUrl": "https://platform.kimi.ai/"
      }
    }
  },
  "mureka": {
    "regions": {
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.mureka.ai/v1",
        "websiteUrl": "https://www.mureka.ai",
        "docsUrl": "https://platform.mureka.ai/docs/"
      }
    }
  },
  "openai": {
    "regions": {
      "global": {
        "protocols": {
          "openai_chat_completions": "https://api.openai.com/v1",
          "openai_responses": "https://api.openai.com/v1"
        },
        "websiteUrl": "https://openai.com",
        "docsUrl": "https://platform.openai.com/docs/models"
      }
    }
  },
  "pixverse": {
    "regions": {
      "cn": {
        "protocols": {},
        "websiteUrl": "https://www.pixverse.ai",
        "docsUrl": "https://help.aliyun.com/zh/model-studio/pixverse-text-to-video-api-reference"
      },
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://app-api.pixverse.ai/openapi/v2",
        "websiteUrl": "https://platform.pixverse.ai",
        "docsUrl": "https://docs.platform.pixverse.ai/"
      }
    }
  },
  "runway": {
    "regions": {
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.dev.runwayml.com/v1",
        "websiteUrl": "https://runwayml.com",
        "docsUrl": "https://docs.dev.runwayml.com/"
      }
    }
  },
  "sand_ai": {
    "regions": {
      "cn": {
        "protocols": {},
        "nativeBaseUrl": "https://api.sand.ai/v2",
        "websiteUrl": "https://sand.ai",
        "docsUrl": "https://platform.sand.ai/docs/get-started/"
      },
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.sand.ai/v2",
        "websiteUrl": "https://sand.ai",
        "docsUrl": "https://platform.sand.ai/docs/get-started/"
      }
    }
  },
  "stability_ai": {
    "regions": {
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.stability.ai",
        "websiteUrl": "https://stability.ai",
        "docsUrl": "https://platform.stability.ai/docs"
      }
    }
  },
  "stepfun": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://api.stepfun.com/v1",
          "openai_responses": "https://api.stepfun.com/v1",
          "anthropic_messages": "https://api.stepfun.com/step_plan"
        },
        "nativeBaseUrl": "https://api.stepfun.com/v1",
        "websiteUrl": "https://www.stepfun.com",
        "docsUrl": "https://platform.stepfun.com/docs/zh"
      }
    }
  },
  "suno": {
    "regions": {
      "global": {
        "protocols": {},
        "websiteUrl": "https://suno.com",
        "docsUrl": "https://suno.com/api"
      }
    }
  },
  "tencent": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://tokenhub.tencentmaas.com/v1",
          "anthropic_messages": "https://tokenhub.tencentmaas.com/anthropic"
        },
        "nativeBaseUrl": "https://tokenhub.tencentmaas.com/v1",
        "websiteUrl": "https://cloud.tencent.com",
        "docsUrl": "https://cloud.tencent.com/document/product/1729"
      }
    }
  },
  "typesafe": {
    "regions": {
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.typesafe.ai/v1",
        "websiteUrl": "https://www.typesafe.ai",
        "docsUrl": "https://docs.typesafe.ai/models"
      }
    }
  },
  "vidu": {
    "regions": {
      "cn": {
        "protocols": {},
        "nativeBaseUrl": "https://api.vidu.cn/ent/v2",
        "websiteUrl": "https://www.vidu.cn",
        "docsUrl": "https://platform.vidu.cn/docs"
      },
      "global": {
        "protocols": {},
        "nativeBaseUrl": "https://api.vidu.com/ent/v2",
        "websiteUrl": "https://www.vidu.com",
        "docsUrl": "https://platform.vidu.com/docs"
      }
    }
  },
  "xai": {
    "regions": {
      "global": {
        "protocols": {
          "openai_chat_completions": "https://api.x.ai/v1",
          "openai_responses": "https://api.x.ai/v1"
        },
        "websiteUrl": "https://x.ai",
        "docsUrl": "https://docs.x.ai/docs/models"
      }
    }
  },
  "xiaomi": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://api.xiaomimimo.com/v1",
          "anthropic_messages": "https://api.xiaomimimo.com/anthropic"
        },
        "websiteUrl": "https://mimo.xiaomi.com",
        "docsUrl": "https://platform.xiaomimimo.com"
      },
      "global": {
        "protocols": {
          "openai_chat_completions": "https://api.xiaomimimo.com/v1",
          "anthropic_messages": "https://api.xiaomimimo.com/anthropic"
        },
        "websiteUrl": "https://mimo.xiaomi.com",
        "docsUrl": "https://platform.xiaomimimo.com"
      }
    }
  },
  "zhipu": {
    "regions": {
      "cn": {
        "protocols": {
          "openai_chat_completions": "https://open.bigmodel.cn/api/paas/v4",
          "anthropic_messages": "https://open.bigmodel.cn/api/anthropic"
        },
        "websiteUrl": "https://www.zhipuai.cn",
        "docsUrl": "https://docs.bigmodel.cn"
      }
    }
  }
};
