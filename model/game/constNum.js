
/**
 * 难度映射
 * @type {allLevelKind[]}
 */
export const allLevel = ['EZ', 'HD', 'IN', 'AT', 'LEGACY']

/**
 * 难度映射
 * @type {levelKind[]}
 */
export const Level = ['EZ', 'HD', 'IN', 'AT']

export const LevelNum = {
    EZ: 0,
    HD: 1,
    IN: 2,
    AT: 3,
    LEGACY: 4,
}

/**redis路径前缀 */
export const redisPath = "phiPlugin"

/**最大难度 */
export const MAX_DIFFICULTY = 18.0

/**
 * 课题模式颜色档位名称。
 * 下标即 challengeModeRank 的百位以上部分（ChallengeMode =
 * Math.floor(challengeModeRank / 100)），0 白表示没有课题成绩，
 * 1-5 依次为 绿/蓝/红/金/彩。
 * @type {string[]}
 */
export const ChallengeModeName = ['白', '绿', '蓝', '红', '金', '彩']

export const APII18NCN = {
    userNotFound: `未找到对应 用户`
}

export const APIBASEURL = "https://phib19.top:8080"
// export const APIBASEURL = "http://localhost:8081"

/**
 * 用户个性化设置项标题与解释
 */
export const USER_SETTING_META = {
    theme: {
        title: '主题风格',
        description: '使用/myset theme <序号>修改，控制图片页面的整体视觉风格，仅影响你的个人渲染结果。'
    },
    b30AvgKind: {
        title: 'B30统计数据展示',
        description: '使用/myset avgkind <序号>修改，控制 B30 均值条展示的数据，可选全部统计、混合显示、仅 B30、仅 Top 或隐藏。'
    },
    b30AvgColor: {
        title: 'B30均值条配色',
        description: '使用/myset avgcolor <序号>修改，控制 B30 均值条的主色，用于快速区分你的展示偏好。'
    },
    allowApiUsage: {
        title: 'API功能开关',
        description: '使用/myset api <序号>修改，关闭后将不再使用在线查分平台相关功能。'
    },
    showB30Analysis: {
        title: 'B30统计分析',
        description: '使用/myset B30分析 <序号>修改，控制 B30 图片末尾的谱面标签能力与等效 RKS 直方图。'
    }
}

/**
 * 用户个性化设置可选项标题与解释
 */
export const USER_SETTING_OPTIONS = {
    theme: {
        default: {
            title: '[0]默认',
            description: '使用插件基础主题，使用随机曲绘作为背景。'
        },
        snow: {
            title: '[1]寒冬',
            description: '在默认的基础上加入飘落雪花元素。'
        },
        star: {
            title: '[2]使一颗心免于哀伤',
            description: '飞萤之火自无梦的长夜亮起，绽放在终竟的明天。'
        },
        dss2: {
            title: '[3]大师赛2',
            description: 'Phigros 大师赛第二赛季主题配色'
        }
    },
    b30AvgKind: {
        all: {
            title: '[0]全部统计',
            description: '展示在相近rks的玩家中全部成绩的平均值统计，信息最完整。将使用全部四种颜色区分不同的相对位置关系。'
        },
        mixed: {
            title: '[1]全部统计（混合显示）',
            description: '计算方法同全部统计，但是将同时展示两个不同阶段的平均值（而不是第一阶段达标后切换第二阶段）。'
        },
        b30: {
            title: '[2]仅 B30',
            description: '展示在相近rks的玩家中只按 B30 成绩平均值统计，关注B30健康度。将使用前两个或后两个颜色，下个选项选择任意一个颜色时将同时使用与其对应的颜色'
        },
        top: {
            title: '[3]仅 Top',
            description: '展示玩家成绩在相近rks的玩家中所有成绩和仅考虑B30成绩中的排名百分比，展示格式：[Top： 全体 / B30]。将全部使用下个选项选择的颜色进行展示'
        },
        none: {
            title: '[4]隐藏',
            description: '不展示B30均值相关信息，界面更简洁。'
        }
    },
    b30AvgColor: {
        red: {
            title: '[0]红',
            description: '高对比暖色，视觉冲击更强。'
        },
        gold: {
            title: '[1]金',
            description: '偏亮金色，强调成就感和层级感。'
        },
        blue: {
            title: '[2]蓝',
            description: '冷色调方案，信息阅读更平稳。'
        },
        green: {
            title: '[3]绿',
            description: '中性偏亮配色，整体观感更清新。'
        }
    },
    allowApiUsage: {
        true: {
            title: '[0]启用',
            description: '允许插件使用在线查分平台相关能力。'
        },
        false: {
            title: '[1]禁用',
            description: '禁用在线查分平台能力，仅使用本地数据。'
        }
    },
    showB30Analysis: {
        true: {
            title: '[0]显示',
            description: '在 B30 图片末尾显示谱面标签能力和等效 RKS 直方图。'
        },
        false: {
            title: '[1]隐藏',
            description: '隐藏完整的 B30 统计分析区域。'
        }
    }
}

export const USER_API_SETTING_META = {
    allowDataCollection: {
        title: '数据收集同意',
        description: '控制是否同意API收集你的游戏数据以提供部分服务，关闭后将同步禁用下方所有选项。'
    },
    allowLeaderboard: {
        title: '排行榜展示',
        description: '同意将你的成绩展示在在线排行榜中，供其他玩家查看和比较。'
    },
    allowDataAggregation: {
        title: '数据聚合',
        description: '同意将你的成绩数据匿名化后用于整体统计分析，分析结果将用于推分建议以及谱面分析、定位等功能。'
    },
    allowPlayerIdSearch: {
        title: '玩家ID搜索',
        description: '同意其他玩家通过你游戏中的的玩家ID搜索到你的成绩信息，便于社交互动和成绩比较。'
    },
    allowUserIdSearch: {
        title: '查分ID搜索/绑定',
        description: '控制是否同意使用用户ID进行绑定，其他玩家可以通过用户id获取到你的成绩信息'
    }
}

export const USER_API_SETTING_OPTIONS = {
    allowDataCollection: {
        true: {
            title: '[1]同意',
            description: ''
        },
        false: {
            title: '[0]拒绝',
            description: '插件将仅使用本地数据，不会上传任何信息。'
        }
    },
    allowLeaderboard: {
        true: {
            title: '[1]同意',
            description: ''
        },
        false: {
            title: '[0]拒绝',
            description: '你的成绩将不会在排行榜中展示。'
        }
    },
    allowDataAggregation: {
        true: {
            title: '[1]同意',
            description: ''
        },
        false: {
            title: '[0]拒绝',
            description: '拒绝将你的成绩数据用于统计分析，插件将不会使用你的数据进行任何形式的分析或报告。'
        }
    },
    allowPlayerIdSearch: {
        true: {
            title: '[1]同意',
            description: ''
        },
        false: {
            title: '[0]拒绝',
            description: '其他人将无法通过你的游戏ID搜索到你的成绩信息。'
        }
    },
    allowUserIdSearch: {
        true: {
            title: '[1]同意',
            description: ''
        },
        false: {    
            title: '[0]拒绝',
            description: '禁止使用用户ID获取存档，将禁用用户ID绑定功能。'
        }
    }
}
