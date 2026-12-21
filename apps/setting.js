import Config from '../components/Config.js'
import picmodle from '../model/render/picmodle.js'
import getInfo from '../model/game/getInfo.js'
import getNotes from '../model/user/getNotes.js'
import phiPluginBase from '../components/baseClass.js'
import { USER_SETTING_META, USER_SETTING_OPTIONS } from '../model/game/constNum.js'
import themeManager from '../model/theme/manager.js'
import themeUseService, { marketThemeErrorMessage } from '../model/theme/useService.js'
import { getThemeInstallRequesterId } from '../model/theme/installGuard.js'
import getBanGroup from '../model/user/getBanGroup.js'
import { isApiCapabilityEnabled } from '../model/user/apiPermission.js'
import { buildQuickCommandSectionsMarkdown, sendMessage } from '../model/render/message.js'
import { menus, settingMessages, marketMessages } from '../model/render/messages.js'

/**@import {botEvent} from '../components/baseClass.js' */

import { createGuobaConfigInfo } from '../components/settings/guoba.js'

// 指令设置页复用集中定义，不再依赖 Guoba 插件入口。
const configInfo = createGuobaConfigInfo(Config, { includeCredentials: false })


export class phihelp extends phiPluginBase {
    constructor() {
        super({
            name: 'phi-setting',
            dsc: 'phigros屁股肉设置',
            event: 'message',
            priority: 1001,
            rule: [
                {
                    reg: `^[#/](pgr|PGR|屁股肉|phi|Phi|(${Config.getUserCfg('config', 'cmdhead')}))(\\s*)(用户设置|个人设置|mysetting|myset)(\\s*.*)?$`,
                    fnc: 'showUserSetting'
                },
                {
                    reg: `^[#/](pgr|PGR|屁股肉|phi|Phi|(${Config.getUserCfg('config', 'cmdhead')}))(\\s*)(设置|set).*$`,
                    fnc: 'set'
                }
            ]
        })

    }

    /**
     * 
     * @param {botEvent} e 
     * @returns 
     */
    async set(e) {
        if (!e.isMaster) {
            return false;
        }
        let schemas = configInfo.schemas

        /**修改设置部分 */
        let msg = e.msg.replace(new RegExp(`^[#/](pgr|PGR|屁股肉|phi|Phi|(${Config.getUserCfg('config', 'cmdhead')}))(\\s*)(设置|set)`), '')
        for (let i in schemas) {
            let schema = schemas[i]
            if (!schema.field) continue

            const field = /**@type {configName} */(schema.field)
            if (msg.match(schema.label)) {
                let value = msg.replace(schema.label, '').trim()
                switch (schema.component) {
                    case 'Select':
                        let options = schema.componentProps?.options
                        if (!options) break;
                        for (let j = 0; j < options.length; j++) {
                            if (options[j].label == value) {
                                Config.modify('config', field, options[j].value)
                                break;
                            }
                        }
                        break;
                    case 'Input':
                        Config.modify('config', field, value)
                        break;
                    case 'InputNumber':
                        Config.modify('config', field, Math.max(Math.min(Number(value), schema.componentProps?.max ?? Infinity), schema.componentProps?.min ?? -Infinity))
                        break;
                    case 'Switch':
                        switch (value) {
                            case 'true':
                            case 'ON':
                            case 'on':
                            case '开启':
                            case '开':
                                Config.modify('config', field, true)
                                break;
                            case 'false':
                            case 'OFF':
                            case 'off':
                            case '关闭':
                            case '关':
                                Config.modify('config', field, false)
                                break;
                            default:
                                break;
                        }
                        break;
                    case 'RadioGroup': {
                        let options = schema.componentProps?.options
                        if (!options) break;
                        for (let j = 0; j < options.length; j++) {
                            if (options[j].label == value) {
                                Config.modify('config', field, options[j].value)
                                break;
                            }
                        }
                        break;
                    }
                    default:
                        break;
                }
            }
        }


        /**渲染图片部分 */
        let config = configInfo.getConfigData()
        let data = []
        for (let i in schemas) {
            let schema = schemas[i]
            switch (schema.component) {
                case 'Divider':
                    data.push({
                        label: schema.label,
                        type: 'divider'
                    })
                    break;
                case 'Select':
                    if (!schema.field) break;
                    // @ts-ignore
                    let value = config[schema.field]
                    let options = schema.componentProps?.options
                    if (!options) break;
                    for (let j = 0; j < options.length; j++) {
                        if (options[j].value == value) {
                            value = options[j].label
                            break;
                        }
                    }
                    data.push({
                        label: schema.label,
                        bottomHelpMessage: schema.bottomHelpMessage,
                        type: 'space',
                        value,
                    })
                    break;
                case 'Input':
                case 'InputNumber':
                    if (!schema.field) break;
                    data.push({
                        label: schema.label,
                        bottomHelpMessage: schema.bottomHelpMessage,
                        type: 'space',
                        // @ts-ignore
                        value: config[schema.field],
                        // @ts-ignore
                        drc: schema.componentProps.addonAfter || ''
                    })
                    break;
                case 'Switch':
                    data.push({
                        label: schema.label,
                        bottomHelpMessage: schema.bottomHelpMessage,
                        type: 'switch',
                        // @ts-ignore
                        value: config[schema.field],
                    })
                    break;
                case 'RadioGroup':
                    if (!schema.field) break;
                    data.push({
                        label: schema.label,
                        bottomHelpMessage: schema.bottomHelpMessage,
                        type: 'space',
                        // @ts-ignore
                        value: schema.componentProps?.options.find(o => o.value == config[schema.field])?.label || '未知',
                    })
                    break;
                default:
                    break;
            }
        }
        // console.info(data)
        let plugin_data = await getNotes.getNotesData(e.user_id)
        sendMessage(e, settingMessages.set.finalMessage({ image: await picmodle.common(e, 'setting', {
                data,
                background: getInfo.getill(getInfo.illlist[Number((Math.random() * (getInfo.illlist.length - 1)).toFixed(0))]),
                theme: plugin_data?.theme || 'star'
            }) }))
    }

    /**
     * 渲染用户个性化设置展示图
     * @param {botEvent} e
     */
    async showUserSetting(e) {
        if (await getBanGroup.get(e, 'help')) {
            sendMessage(e, settingMessages.showUserSetting.banned, { at: true })
            return false
        }
        let pluginData = await getNotes.getNotesData(e.user_id)

        /**@type {Record<'theme' | 'b30AvgKind' | 'b30AvgColor' | 'allowApiUsage' | 'showB30Analysis', string[]>} */
        const settingKeyAlias = {
            theme: ['theme', '主题', '主题风格'],
            b30AvgKind: ['b30avgkind', 'b30kind', 'avgkind', '均值范围', '统计范围', '均值类型'],
            b30AvgColor: ['b30avgcolor', 'avgcolor', '颜色', '配色', '均值颜色'],
            allowApiUsage: ['api', 'allowapiusage', 'api开关', 'api功能', 'api功能开关', '在线api', '是否允许使用api'],
            showB30Analysis: ['showb30analysis', 'b30analysis', 'b30分析', '统计分析', 'b30统计分析', '分析区域']
        }

        /**@type {Record<'theme' | 'b30AvgKind' | 'b30AvgColor' | 'allowApiUsage' | 'showB30Analysis', Record<string, string>>} */
        const settingValueAlias = {
            theme: {
                default: 'default',
                snow: 'snow',
                star: 'star',
                dss2: 'dss2',
                默认: 'default',
                寒冬: 'snow',
                星空: 'star',
                使一颗心免于哀伤: 'star',
                大师赛2: 'dss2'
            },
            b30AvgKind: {
                all: 'all',
                mixed: 'mixed',
                b30: 'b30',
                top: 'top',
                none: 'none',
                全部: 'all',
                全部统计: 'all',
                混合显示: 'mixed',
                '全部统计（混合显示）': 'mixed',
                仅b30: 'b30',
                仅top: 'top',
                不展示: 'none',
                关: 'none',
                隐藏: 'none'
            },
            b30AvgColor: {
                red: 'red',
                gold: 'gold',
                blue: 'blue',
                green: 'green',
                红: 'red',
                红色: 'red',
                金: 'gold',
                金色: 'gold',
                蓝: 'blue',
                蓝色: 'blue',
                绿: 'green',
                绿色: 'green'
            },
            allowApiUsage: {
                true: 'true',
                false: 'false',
                on: 'true',
                off: 'false',
                开: 'true',
                关: 'false',
                开启: 'true',
                关闭: 'false',
                允许: 'true',
                禁止: 'false',
                启用: 'true',
                禁用: 'false',
                是: 'true',
                否: 'false',
                1: 'true',
                0: 'false'
            },
            showB30Analysis: {
                true: 'true',
                false: 'false',
                on: 'true',
                off: 'false',
                开: 'true',
                关: 'false',
                开启: 'true',
                关闭: 'false',
                显示: 'true',
                隐藏: 'false',
                是: 'true',
                否: 'false',
                1: 'true',
                0: 'false'
            }
        }

        const usage = [
            '用法示例：',
            `/${Config.getUserCfg('config', 'cmdhead')} 用户设置`,
            `/${Config.getUserCfg('config', 'cmdhead')} 用户设置 主题 star`,
            `/${Config.getUserCfg('config', 'cmdhead')} 用户设置 主题 3`,
            `/${Config.getUserCfg('config', 'cmdhead')} 用户设置 均值范围 b30`,
            `/${Config.getUserCfg('config', 'cmdhead')} 用户设置 配色 gold`,
            `/${Config.getUserCfg('config', 'cmdhead')} 用户设置 API开关 关闭`,
            `/${Config.getUserCfg('config', 'cmdhead')} 用户设置 B30分析 关闭`
        ].join('\n')

        const rawArgs = e.msg.replace(new RegExp(`^[#/](pgr|PGR|屁股肉|phi|Phi|(${Config.getUserCfg('config', 'cmdhead')}))(\\s*)(用户设置|个人设置|mysetting|myset)`), '').trim()

        if (rawArgs) {
            const normalized = rawArgs.replace(/[：:=]/g, ' ').replace(/\s+/g, ' ').trim()
            const args = normalized.split(' ')

            if (args.length < 2) {
                sendMessage(e, settingMessages.showUserSetting.missingArgs(usage), { at: true })
                return true
            }

            const keyInput = args[0].toLowerCase()
            const valueInputRaw = args.slice(1).join('')
            const valueInput = valueInputRaw.toLowerCase()

            /**@type {'theme' | 'b30AvgKind' | 'b30AvgColor' | 'allowApiUsage' | 'showB30Analysis' | null} */
            let settingKey = null
            for (const key of /**@type {('theme' | 'b30AvgKind' | 'b30AvgColor' | 'allowApiUsage' | 'showB30Analysis')[]} */ (Object.keys(settingKeyAlias))) {
                if (settingKeyAlias[key].map(i => i.toLowerCase()).includes(keyInput)) {
                    settingKey = key
                    break
                }
            }

            if (!settingKey) {
                sendMessage(e, settingMessages.showUserSetting.unknownSetting(args[0], usage), { at: true })
                return true
            }

            if (settingKey === 'theme' && await getBanGroup.get(e, 'theme')) {
                sendMessage(e, settingMessages.showUserSetting.themeBanned, { at: true })
                return false
            }

            /** 主题选项动态合并内置 + 自定义主题，其余设置项保持静态数据源 */
            /** @param {string} key */
            const getOptions = (key) => key === 'theme'
                ? themeManager.getThemeOptions(pluginData.theme)
                : /** @type {any} */ (USER_SETTING_OPTIONS)[key]
            let optionMap = /** @type {Record<string, { title: string, description: string }>} */ (getOptions(settingKey))
            let optionKeys = Object.keys(optionMap)
            const valueAliasMap = settingValueAlias[settingKey]

            let canonicalValue = valueAliasMap[valueInput] || valueAliasMap[valueInputRaw] || valueInputRaw
            if (settingKey === 'theme' && /^[a-z][a-z0-9_-]{0,119}$/.test(valueInput)) canonicalValue = valueInput

            // 支持通过 1 开始的序号选择：1=第一个选项
            if (/^\d+$/.test(valueInputRaw)) {
                const optionIndex = Number(valueInputRaw)
                if (optionIndex >= 0 && optionIndex < optionKeys.length) {
                    canonicalValue = optionKeys[optionIndex]
                }
            }

            const selectedTheme = settingKey === 'theme' ? themeManager.getTheme(canonicalValue) : null
            const shouldPrepareTheme = settingKey === 'theme'
                && /^[a-z][a-z0-9_-]{0,119}$/.test(canonicalValue)
                && (!optionMap[canonicalValue] || selectedTheme?.marketInstalled)
            if (shouldPrepareTheme) {
                if (!selectedTheme && !isApiCapabilityEnabled('customTheme')) {
                    sendMessage(e, settingMessages.showUserSetting.themeApiDisabled, { at: true })
                    return true
                }
                sendMessage(e, settingMessages.showUserSetting.preparingTheme(canonicalValue), { at: true })
                try {
                    await themeUseService.use(canonicalValue, { requesterId: getThemeInstallRequesterId(e) })
                    // 下载期间用户数据可能已由其他命令更新；保存前重新读取，避免覆盖并发修改。
                    pluginData = await getNotes.getNotesData(e.user_id)
                    optionMap = /** @type {Record<string, { title: string, description: string }>} */ (getOptions(settingKey))
                    optionKeys = Object.keys(optionMap)
                } catch (error) {
                    sendMessage(e, marketMessages.themeError(marketThemeErrorMessage(error)), { at: true })
                    return true
                }
            }

            if (!optionMap[canonicalValue]) {
                const optionalValues = optionKeys.map((value, index) => `${index}. ${value}`).join(' / ')
                sendMessage(e, settingMessages.showUserSetting.invalidValue(valueInputRaw, USER_SETTING_META[settingKey].title, optionalValues), { at: true })
                return true
            }

            if (settingKey === 'allowApiUsage' || settingKey === 'showB30Analysis') {
                pluginData[settingKey] = canonicalValue === 'true'
            } else if (settingKey === 'theme' && typeof pluginData.setThemePreference === 'function') {
                pluginData.setThemePreference(canonicalValue)
            } else {
                // @ts-ignore
                pluginData[settingKey] = canonicalValue
            }
            if (!getNotes.putNotesData(e.user_id, pluginData)) {
                sendMessage(e, settingMessages.showUserSetting.saveFailed, { at: true })
                return true
            }

            sendMessage(e, settingMessages.showUserSetting.success(USER_SETTING_META[settingKey].title, optionMap[canonicalValue].title), { at: true })
        }

        /**
         * @param {'theme' | 'b30AvgKind' | 'b30AvgColor' | 'allowApiUsage' | 'showB30Analysis'} key
         * @param {string} current
         */
        const buildItem = (key, current) => {
            const options = /** @type {Record<string, { title: string, description: string }>} */ (key === 'theme'
                ? themeManager.getThemeOptions(current)
                : USER_SETTING_OPTIONS[key])
            return {
                key,
                title: USER_SETTING_META[key].title,
                description: USER_SETTING_META[key].description,
                currentTitle: options[current]?.title || current,
                options: Object.keys(options).map((value) => ({
                    value,
                    title: options[value].title,
                    description: options[value].description,
                    selected: value === current
                }))
            }
        }

        /** 主题展示固定为四个内置项 + 一个整行的市场主题入口。 */
        /** @param {string} current */
        const buildThemeItem = (current) => {
            const builtins = /** @type {Record<string, {title:string, description:string}>} */ (USER_SETTING_OPTIONS.theme)
            const customTheme = themeManager.isCustomTheme(current) ? themeManager.getTheme(current) : null
            const commandHead = `${Config.getUserCfg('config', 'cmdhead')}`
            const marketGuide = `/${commandHead} market 查看列表；/${commandHead} market detail <slug> 查看详情；/${commandHead} market <slug> 使用主题，首次使用会自动下载。`
            return {
                key: 'theme',
                title: USER_SETTING_META.theme.title,
                description: USER_SETTING_META.theme.description,
                currentTitle: customTheme?.name || builtins[current]?.title || current,
                options: [
                    ...Object.keys(builtins).map(value => ({
                        value,
                        title: builtins[value].title,
                        description: builtins[value].description,
                        selected: value === current,
                    })),
                    {
                        value: customTheme?.id || '__market__',
                        title: customTheme?.name || '自定义',
                        description: marketGuide,
                        selected: Boolean(customTheme),
                        fullWidth: true,
                    },
                ],
            }
        }

        const currentSettings = {
            theme: pluginData?.theme || 'default',
            b30AvgKind: pluginData?.b30AvgKind || 'all',
            b30AvgColor: pluginData?.b30AvgColor || 'red',
            allowApiUsage: pluginData?.allowApiUsage !== false,
            showB30Analysis: pluginData?.showB30Analysis !== false,
        }

        const data = {
            pageTitle: 'Phi-Plugin 用户设置',
            pageDescription: '以下选项为你的个人偏好展示，选择结果将用于对应图片渲染。',
            items: [
                buildThemeItem(currentSettings.theme),
                buildItem('b30AvgKind', currentSettings.b30AvgKind),
                buildItem('b30AvgColor', currentSettings.b30AvgColor),
                buildItem('allowApiUsage', String(currentSettings.allowApiUsage)),
                buildItem('showB30Analysis', String(currentSettings.showB30Analysis))
            ]
        }

        sendMessage(e, {
            image: await picmodle.common(e, 'setting', {
                ...data,
                background: getInfo.getill(getInfo.illlist[Number((Math.random() * (getInfo.illlist.length - 1)).toFixed(0))]),
                theme: currentSettings.theme
            }, 'userSetting'),
            markdown: buildQuickCommandSectionsMarkdown(menus.userSettingSections(currentSettings)),
        }, { at: true })
        return true
    }
}
