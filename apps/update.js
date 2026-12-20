import { createRequire } from "module";
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fetchUpstream, fileChanges, updatePlan } from '../model/filesystem/updateDiff.js'
import lodash from "lodash";
import Config from "../components/Config.js";
import getInfo from "../model/game/getInfo.js";
import { originalIllPath, pluginRoot } from "../model/filesystem/path.js";
import fs from 'node:fs';
import phiPluginBase from "../components/baseClass.js";
import logger from "../components/Logger.js";
import platform from "../components/platform/index.js";
import { sendMessage } from "../model/render/message.js";
import { updateMessages, updateWords } from "../model/render/messages.js";

const require = createRequire(import.meta.url);
const execGit = promisify(execFile)
const { exec, execSync } = require("child_process");

// 是否在更新中
let uping = false;

/**
 * @param {string} filePath
 */
function shellPath(filePath) {
    return `"${filePath.replace(/\\/g, '/').replace(/"/g, '\\"')}"`
}

/**
 * 处理插件更新
 */
export class phiupdate extends phiPluginBase {
    constructor() {
        super({
            name: "phi-plugin更新",
            event: "message",
            priority: 1009,
            rule: [
                {
                    reg: `^[/#](pgr|PGR|屁股肉|phi|Phi|(${Config.getUserCfg('config', 'cmdhead')}))(\\s*)(强制|qz)?(更新|gx)$`,
                    fnc: "update",
                },
                {
                    reg: `^[#/](pgr|PGR|屁股肉|phi|Phi|(${Config.getUserCfg('config', 'cmdhead')}))(\\s*)(下载|更新|gx|down|up)\\s*(曲绘|ill)$`,
                    fnc: "ill_update",
                },
            ],
        });
    }

    /**
     * rule - 更新phi-plugin
     * @returns
     */
    async update() {
        if (!this.e.isMaster) {
            sendMessage(this.e, updateMessages.update.noPermission)
            return false;
        }

        /** 检查是否正在更新中 */
        if (uping) {
            await sendMessage(this.e, updateMessages.update.updating)
            return;
        }

        const isForce = this.e.msg.includes("强制") || this.e.msg.includes("qz");
        uping = true
        try {
            if (!(await this.checkGit())) return
            const plan = await this.runUpdate(isForce)
            if (!plan) return
            if (plan.reload) await getInfo.reloadAllInfo()
            if (plan.total) {
                const log = await this.getLog(pluginRoot, `${this.oldCommitId}..HEAD`)
                if (log.length) await sendMessage(this.e, updateMessages.log.text(log))
            }
            if (Config.getUserCfg('config', 'autoPullPhiIll')) await this.updateArtwork(true)
            if (plan.restart) setTimeout(() => this.restart(), 2000)
        } catch (err) {
            await sendMessage(this.e, updateMessages.update.failed(err))
            logger.error(err)
        } finally {
            uping = false
        }
    }

    restart() {
        platform.restartBot(this.e)
    }

    /** @param {string} command */
    async runGit(command) {
        const result = await this.execSync(command)
        if (!result.error) return true
        await this.gitErr(result.error, result.stdout)
        return false
    }

    fetchUpstream = fetchUpstream

    /** @param {boolean} isForce */
    async runUpdate(isForce) {
        const repoPath = shellPath(pluginRoot)
        const git = `git -C ${repoPath}`
        const words = updateMessages.update
        this.oldCommitId = await this.getcommitId()
        if (isForce && !await this.runGit(`${git} fetch --all --prune`)) return
        const target = isForce ? 'origin/main' : await this.fetchUpstream(pluginRoot)
        let changes = await this.fileChanges(pluginRoot, isForce ? target : `HEAD...${target}`, isForce)
        if (isForce) {
            const command = `${git} reset --hard origin/main && ${git} clean -fd -e resources/themes/`
            if (!await this.runGit(command)) return
        } else if (changes.length) {
            if (!await this.runGit(`${git} merge --no-edit ${target}`)) return
            changes = await this.fileChanges(pluginRoot, `${this.oldCommitId}..HEAD`)
        }
        if (!changes.length) await sendMessage(this.e, words.upToDate(await this.getTime()))
        return updatePlan(changes)
    }

    fileChanges = fileChanges

    /** @param {string} cwd @param {string} range */
    async getLog(cwd, range) {
        const { stdout } = await execGit('git', ['log', '--reverse', '--format=%s', range, '--'], { cwd })
        return stdout.trimEnd().split('\n').filter(Boolean)
    }

    /**
     * 获取上次提交的commitId
     * @param {string} plugin 插件名称
     * @returns
     */
    async getcommitId(plugin = "") {
        let cm = `git -C ${shellPath(pluginRoot)} rev-parse --short HEAD`;

        let commitId = await execSync(cm, { encoding: "utf-8" });
        commitId = lodash.trim(commitId);

        return commitId;
    }

    /**
     * 获取本次更新插件的最后一次提交时间
     * @param {string} plugin 插件名称
     * @returns
     */
    async getTime(plugin = "") {
        let cm = `cd ${shellPath(pluginRoot)} && git log -1 --oneline --pretty=format:"%cd" --date=format:"%m-%d %H:%M"`;

        let time = "";
        try {
            time = await execSync(cm, { encoding: "utf-8" });
            time = lodash.trim(time);
        } catch (error) {
            // @ts-ignore
            logger.error(error.toString());
            time = updateWords.time.failed;
        }
        return time;
    }


    /**
     * rule - 更新曲绘
     * @returns
     */
    async ill_update() {
        if (!this.e.isMaster) {
            sendMessage(this.e, updateMessages.ill_update.noPermission)
            return false;
        }

        /** 检查是否正在更新中 */
        if (uping) {
            await sendMessage(this.e, updateMessages.ill_update.updating)
            return;
        }

        uping = true
        try {
            if (await this.checkGit()) await this.updateArtwork()
        } finally {
            uping = false
        }
    }

    async updateArtwork(automatic = false) {
        try {
            if (fs.existsSync(`${originalIllPath}/.git`)) {
                await this.ill_runUpdate(automatic)
            } else {
                await this.ill_clone()
            }
        } catch (err) {
            logger.error(err)
            await sendMessage(this.e, updateMessages.update.illFailed(err))
        }
    }

    async ill_clone() {
        await execGit('git', ['clone', '--depth=1', '--', this.getDownIllUrl(), originalIllPath])
        await this.artworkFinished()
    }

    async artworkFinished() {
        const log = await this.getLog(originalIllPath, 'HEAD')
        if (log.length) await sendMessage(this.e, updateMessages.log.text(log))
    }

    async ill_runUpdate(automatic = false) {
        const repoPath = shellPath(originalIllPath)
        await execGit('git', ['-C', originalIllPath, 'remote', 'set-url', 'origin', this.getDownIllUrl()])
        if (!await this.runGit(`git -C ${repoPath} fetch --all --prune --depth=1`)) return
        const changes = await this.fileChanges(originalIllPath, 'origin/main', true)
        if (!changes.length) {
            if (!automatic) await sendMessage(this.e, updateMessages.ill.upToDate(await this.ill_getTime()))
            return
        }
        // 清理浅克隆遗留的不可达对象
        const command = [
            `git -C ${repoPath} reset --hard origin/main`,
            `git -C ${repoPath} clean -fd`,
            `git -C ${repoPath} reflog expire --expire=now --expire-unreachable=now --all`,
            `git -C ${repoPath} repack -a -d -q`
        ].join(" && ");
        if (await this.runGit(command)) await this.artworkFinished()
    }

    getDownIllUrl() {
        const downIllUrl = String(Config.getUserCfg('config', 'downIllUrl') || '').trim()
        let url
        try {
            url = new URL(downIllUrl)
        } catch (err) {
            return downIllUrl
        }
        if (url.hostname !== 'github.com') {
            return downIllUrl
        }

        const githubProxy = Config.getUserCfg('config', 'githubProxy')
        if (githubProxy === false || githubProxy === 'false' || githubProxy === '') {
            return downIllUrl
        }
        if (!githubProxy) {
            return downIllUrl
        }
        return `${String(githubProxy).replace(/\/$/, '')}/${downIllUrl}`
    }

    /**
     * 获取本次更新插件的最后一次提交时间
     * @returns
     */
    async ill_getTime() {
        let cm = `cd ${shellPath(originalIllPath)} && git log -1 --oneline --pretty=format:"%cd" --date=format:"%m-%d %H:%M"`;

        let time = "";
        try {
            time = await execSync(cm, { encoding: "utf-8" });
            time = lodash.trim(time);
        } catch (error) {
            // @ts-ignore
            logger.error(error.toString());
            time = updateWords.time.failed;
        }
        return time;
    }

    /**
     * 处理更新失败的相关函数
     * @param {string} err
     * @param {string} stdout
     * @returns
     */
    async gitErr(err, stdout) {
        let errMsg = err.toString();
        stdout = stdout.toString();

        if (errMsg.includes("Timed out")) {
            // @ts-ignore
            let remote = errMsg.match(/'(.+?)'/g)[0].replace(/'/g, "");
            await sendMessage(this.e, updateMessages.gitErr.timeout(remote));
            return;
        }

        if (/Failed to connect|unable to access/g.test(errMsg)) {
            // @ts-ignore
            let remote = errMsg.match(/'(.+?)'/g)[0].replace(/'/g, "");
            await sendMessage(this.e, updateMessages.gitErr.connectFailed(remote));
            return;
        }

        if (errMsg.includes("be overwritten by merge")) {
            await sendMessage(this.e, updateMessages.gitErr.conflict(errMsg));
            return;
        }

        if (stdout.includes("CONFLICT")) {
            // @ts-ignore
            await sendMessage(this.e, updateMessages.gitErr.conflictWithOutput(errMsg, stdout));
            return;
        }

        // @ts-ignore
        await sendMessage(this.e, updateMessages.gitErr.output(errMsg, stdout));
    }

    /**
     * 异步执行git相关命令
     * @param {string} cmd git命令
     * @returns
     */
    async execSync(cmd) {
        return new Promise((resolve, reject) => {
            exec(cmd, { windowsHide: true }, (error, stdout, stderr) => {
                resolve({ error, stdout, stderr });
            });
        });
    }

    /**
     * 检查git是否安装
     * @returns
     */
    async checkGit() {
        let ret = await execSync("git --version", { encoding: "utf-8" });
        if (!ret || !ret.includes("git version")) {
            await sendMessage(this.e, updateMessages.checkGit.gitMissing)
            return false;
        }
        return true;
    }
}
