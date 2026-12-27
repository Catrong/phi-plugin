import { messageHead } from './action.js'
/** @import { MessageParts } from './types.js' */
import { menus } from './menus.js'
import { commonMessages } from './common.js'
/** @import { messagesClass } from './catalog.js' */

/**
 * @description apps/help.js
 * @satisfies {messagesClass}
 */
export const helpMessages = {
    help: {
        banned: commonMessages.banned,
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.help() }),
    },
    tkhelp: {
        banned: commonMessages.banned,
        tokenHelp: () => {
            const head = messageHead();
            return ({
                text: (`sessionToken有关帮助：\n【推荐】：扫码登录TapTap获取token\n指令：/${head} bind qrcode\n【基础方法】详见《Phigros非官方查分指引》：https://kdocs.cn/l/cvMDjWPTNaz4\n绑定sessionToken指令：\n/${head} bind <sessionToken>`),
                button: menus.bind()
            });
        },
    },
    apihelp: {
        notConnected: { text: '这里没有连接查分平台哦！' },
        capabilityDisabled: { text: 'Bot 主人已关闭在线查分功能。' },
        userDisabled: { text: '你已在本地用户设置中禁用 API 功能，可在 /myset 中重新开启。' },
        finalMessage: (/** @type {{image?: MessageParts['image']}} */ parts) => ({ ...parts, button: menus.apiHelp() }),
    },
}
