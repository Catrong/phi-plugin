import { messageHead } from './action.js'
import { menus } from './menus.js'
import { commonMessages } from './common.js'
/** @import { messagesClass } from './catalog.js' */

/**
 * @description apps/session.js
 * @satisfies {messagesClass}
 */
export const sessionMessages = {
    bind: {
        banned: commonMessages.banned,
        // apiBindSuccess: (/** @type {string} */ apiUserId) => `绑定成功！您的查分ID为：${apiUserId}，请妥善保管嗷！`,
        apiSaveUnavailable: { text: '绑定已成功，但暂时无法读取 API 存档，请稍后执行更新。' },
        /**
         * @param {string} apiUserId
         */
        apiUserNotFound: (apiUserId) => {
            const head = messageHead();
            return {
                text: `没有找到${apiUserId}对应的用户，请确认对应用户开启了 apiUserId 绑定权限哦！\n帮助：/${head} tk help\n获取二维码：/${head} bind qrcode\n普通绑定：/${head} bind <sessionToken>`,
                button: menus.bind()
            };
        },
        apiUnavailable: { text: '这里没有连接查分平台哦！请使用sessionToken进行绑定！' },
        missingToken: () => {
            const head = messageHead();
            return {
                text: (`喂喂喂！你还没输入sessionToken呐，如果不知道自己的sessionToken可以尝试扫码绑定嗷！\n帮助：/${head} tk help\n获取二维码：/${head} bind qrcode\n普通绑定：/${head} bind <sessionToken>`),
                button: menus.bind()
            };
        },
        /**
         * @param {Buffer} image
         * @param {number} time
         */
        qrcodeImageHint: (image, time) => ({ image, text: `请识别二维码并按照提示进行登录嗷！请勿错扫他人二维码。请注意，登录TapTap可能造成账号及财产损失，请在信任Bot来源的情况下扫码登录。\n二维码剩余时间:${time}` }),
        /**
         * 
         * @param {number} time 
         * @param {string} qrcode 
         */
        qrcodeLinkHint: (time, qrcode) =>
            ({ text: `请点击链接进行登录嗷！请勿使用他人的链接。请注意，登录TapTap可能造成账号及财产损失，请在信任Bot来源的情况下扫码登录。\n链接剩余时间:${time}\n${qrcode}` }),
        qrcodeImageOnly: { text: '请识别二维码并按照提示进行登录嗷！请勿错扫他人二维码。请注意，登录TapTap可能造成账号及财产损失，请在信任Bot来源的情况下扫码登录。' },
        /** 
         * @param {string} url 
         */
        qrcodeLinkOnly: (url) =>
            ({ text: `请点击链接进行登录嗷！请勿使用他人的链接。请注意，登录TapTap可能造成账号及财产损失，请在信任Bot来源的情况下扫码登录。\n${url}` }),
        qrcodeScanned: { text: '二维码已扫描，请确认登录' },
        timeout: { text: '操作超时，请重试QAQ！' },
        tokenFailed: { text: '获取 sessionToken 失败，请确认 Phigros 已登录 TapTap 账号并同步。' },
        binding: { text: '正在绑定，请稍等一下哦！\n >_<' },
        // /**
        //  * @param {boolean} apiBindingSucceeded
        //  */
        // localBindSuccess: (apiBindingSucceeded) => {
        //     const head = messageHead();
        //     return {
        //         text: (`${apiBindingSucceeded ? '' : 'API绑定不可用，已按当前 Bot 本地状态完成绑定。\n'}请注意保护好自己的sessionToken呐！如果需要获取已绑定的sessionToken可以私聊发送 /${head} sessionToken 哦！`),
        //     };
        // },
        updateFailed: { text: '更新失败，请检查 sessionToken 是否正确。' },
        /**
         * @param {any} image
         * @param {string} playerId
         * @param {object} [option]
         * @param {string} [option.apiUserId]
         * @param {boolean} [option.apiFailed] - API绑定失败的错误信息
         */
        bindSuccess: (image, playerId, option) => {
            const msgs = ['绑定成功！'];
            msgs.push(`PlayerId: ${playerId}`);
            option?.apiUserId && msgs.push(`API查分Id: ${option.apiUserId}`);
            option?.apiFailed && msgs.push(`API绑定不可用，已按当前 Bot 本地状态完成绑定。`);
            return {
                image,
                text: msgs.join('\n'),
                button: menus.session(),
            };
        },
    },
    update: {
        banned: commonMessages.banned,
        updating: { text: '正在更新，请稍等一下哦！>_<' },
        noSave: () => { const head = messageHead(); return ({ text: (`没有找到你的存档，请先绑定sessionToken哦！如果不知道自己的sessionToken可以尝试扫码绑定嗷！\n帮助：/${head} tk help\n获取二维码：/${head} bind qrcode\n普通绑定：/${head} bind <sessionToken>`) }); },
        tokenFailed: { text: '更新失败，请检查 sessionToken 是否正确。' },
        failed: { text: '更新失败，请稍后重试。' },
        /**
         * @param {any} image
         * @param {string} playerId
         */
        updateSuccess: (image, playerId) => ({
            image,
            text: `PlayerId: ${playerId}`,
            button: menus.update()
        }),
    },
    unbind: {
        banned: commonMessages.banned,
        noCredentials: { text: '没有找到你的存档信息嗷！' },
        timeout: { text: '超时已取消，请注意 @Bot 进行回复哦！' },
        confirm: { text: '解绑只会清除当前 Bot 本地保存的绑定、存档和历史，不会修改 API 数据。真的要这么做吗？（确认/取消）' },
        success: { text: '当前 Bot 本地解绑成功' },
        noSave: { text: '没有找到你的存档哦！' },
        cancelled: { text: '取消成功！' },
        failed: (/** @type {any} */ error) => ({ text: error }),
    },
    clean: {
        timeout: { text: '超时已取消，请注意 @Bot 进行回复哦！' },
        confirm: { text: '请注意，本操作将会删除Phi-Plugin关于您的所有信息QAQ！（确认/取消）' },
        success: { text: '清除数据成功' },
        cancelled: { text: '取消成功！' },
        failed: (/** @type {any} */ error) => ({ text: error }),
    },
    getSstk: {
        privateOnly: { text: '请私聊使用嗷' },
        notBound: { text: '未绑定存档，请先绑定存档嗷！' },
        tokenInfo: (/** @type {{playerId:string,sessionToken:string,objectId:string,userId:string,apiId:string}} */ data) =>
            ({ text: `PlayerId: ${data.playerId}\nsessionToken: ${data.sessionToken}\nObjectId: ${data.objectId}\nQQId: ${data.userId}\nAPIId: ${data.apiId || '未绑定'}` }),
    },
}
