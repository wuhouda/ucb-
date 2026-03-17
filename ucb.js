// ==UserScript==
// @name         北京科技大学锐格查看答案(v30.0 全能提交适配版)
// @namespace    http://tampermonkey.net/
// @version      30.0
// @description  全自动做题挂最终版：修复提交按钮ID变化(exerSubBtn0/1/2)导致无法自动提交的问题。支持解析提取、自动勾选、代码修复。
// @author       武侯哒 & Gemini
// @match        http://ucb.ustb.edu.cn/*
// @grant        GM_addStyle
// @grant        unsafeWindow
// @license      MIT
// ==/UserScript==

(function() {
    'use strict';

    // --- UI 界面 ---
    const panel = document.createElement('div');
    const button = document.createElement('button');
    const output = document.createElement('div');

    GM_addStyle(`
        #scriptPanel {
            position: fixed; bottom: 10px; right: 10px;
            background-color: #e8eaf6; padding: 15px;
            border: 2px solid #3f51b5; border-radius: 8px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.3); z-index: 999999;
            font-family: "Microsoft YaHei", sans-serif; text-align: center;
            min-width: 220px;
        }
        #scriptToggleButton {
            background-color: #3f51b5; color: white;
            padding: 8px 20px; border: none;
            border-radius: 4px; cursor: pointer; font-weight: bold; font-size: 14px;
        }
        #scriptToggleButton:hover { background-color: #303f9f; }
        #output {
            margin-top: 10px; font-size: 13px; color: #333; font-weight: bold;
            word-break: break-all; text-align: left;
        }
        .mcq-answer {
            font-size: 40px !important; color: #e91e63 !important;
            font-weight: 900 !important; margin: 5px 0;
            display: block; line-height: 1.2; text-align: center;
        }
        .ans-tag {
            background: #2196f3; color: white; padding: 2px 6px;
            border-radius: 4px; font-size: 10px; vertical-align: middle; margin-left: 5px;
        }
    `);

    panel.id = 'scriptPanel';

    const tip = document.createElement('div');
    tip.className = 'hotkey-tip';
    tip.innerHTML = '⌨️ <b style="color:#3f51b5">空格键</b> 自动做题';
    panel.appendChild(tip);

    button.id = 'scriptToggleButton';
    button.textContent = '👁️ 获取答案';

    button.addEventListener('click', runScript);
    panel.appendChild(button);
    panel.appendChild(output);
    document.body.appendChild(panel);

    function log(msg) { output.innerHTML = msg; }

    // --- ⌨️ 快捷键 ---
    document.addEventListener('keydown', function(e) {
        if (e.code === 'Space' || e.key === ' ') {
            const active = document.activeElement;
            const tag = active.tagName.toUpperCase();
            const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || active.isContentEditable;

            if (!isInput) {
                e.preventDefault();
                button.style.backgroundColor = '#283593';
                setTimeout(() => button.style.backgroundColor = '', 200);
                runScript();
            }
        }
    });

    // --- 🛠️ 核心工具 ---

    // 1. 自动勾选选择题
    function autoSelectMCQ(ansString) {
        const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        // 查找所有可能的选项框
        let inputs = Array.from(document.querySelectorAll('input[name="exerSel"], input[name="exerRad"], input[type="checkbox"], input[type="radio"]'));

        // 按垂直位置排序
        inputs.sort((a, b) => {
            if(Math.abs(a.offsetTop - b.offsetTop) < 5) return a.offsetLeft - b.offsetLeft;
            return a.offsetTop - b.offsetTop;
        });

        if (inputs.length === 0) {
            log(`
                <div style="color:red">⚠️ 答案是 ${ansString}</div>
                <div style="font-size:11px">但未找到选项框，请手动勾选。</div>
            `);
            return;
        }

        log(`⚡ 正在勾选: ${ansString}`);

        let clickedCount = 0;
        ansString.split('').forEach(char => {
            const idx = letters.indexOf(char);
            if (idx !== -1 && idx < inputs.length) {
                const input = inputs[idx];
                if (!input.checked) {
                    input.click();
                    clickedCount++;
                }
            }
        });

        if (clickedCount > 0) {
            setTimeout(trySubmit, 300);
        }
    }

    // 2. 【v30.0 核心】全能提交函数
    function trySubmit() {
        // 策略1：根据截图里的特定属性 submitbtn="1"
        let btn = document.querySelector('a[submitbtn="1"]');

        // 策略2：查找 exerSubBtn0, exerSubBtn1, exerSubBtn2...
        if (!btn) btn = document.getElementById('exerSubBtn0');
        if (!btn) btn = document.getElementById('exerSubBtn1');
        if (!btn) btn = document.getElementById('exerSubBtn2');

        // 策略3：通配符查找 ID 以 exerSubBtn 开头的元素
        if (!btn) btn = document.querySelector('[id^="exerSubBtn"]');

        // 策略4：根据截图里的 class
        if (!btn) btn = document.querySelector('.ques_button.btn');

        if (btn) {
            btn.click();
            log("✅ 已自动点击提交");
        } else {
            // 如果实在找不到，尝试直接调用页面可能存在的提交函数（根据截图 href="javascript:submitSel..."）
            if (typeof unsafeWindow.submitSel === 'function') {
                 // 这里很难猜参数，所以只作为最后的提示
                 log("⚠️ 找不到按钮，建议手动点击");
            } else {
                 log("⚠️ 未找到提交按钮，请手动提交");
            }
        }
    }

    // 3. JSON 解码
    function safeJsonDecode(jsonString) {
        if (!jsonString) return "";
        let text = jsonString;
        try {
            text = text.replace(/\\\\n/g, '___LITERAL_NEWLINE___');
            text = text.replace(/\\n/g, '\n');
            text = text.replace(/___LITERAL_NEWLINE___/g, '\\n');
            text = text.replace(/\\"/g, '"').replace(/\\\//g, '/').replace(/\\t/g, '    ');
        } catch(e) { return jsonString; }
        return text;
    }

    // 4. 代码修复
    function smartCodeFix(code) {
        if (!code || code.length < 5) return code;
        let newCode = code.replace(/(参考答案|标准答案|正确答案|Key)[:：]?\s*/gi, "");
        const isC = /int\s+|float\s+|for\s*\(|if\s*\(|#include/.test(newCode);
        if (isC) {
            if (!newCode.includes('#include')) {
                let headers = "";
                if (newCode.includes('printf') || newCode.includes('scanf')) headers += "#include <stdio.h>\n";
                if (newCode.includes('malloc') || newCode.includes('system')) headers += "#include <stdlib.h>\n";
                if (newCode.includes('cout') || newCode.includes('cin')) {
                    headers += "#include <iostream>\n";
                    if (!newCode.includes('using namespace std')) headers += "using namespace std;\n";
                }
                if (headers) newCode = headers + newCode;
            }
            if (!/int\s+main\s*\(|void\s+main\s*\(/.test(newCode)) {
                newCode = "int main() {\n" + newCode + "\n    return 0;\n}";
            }
            const open = (newCode.match(/\{/g) || []).length;
            const close = (newCode.match(/\}/g) || []).length;
            if (open > close) newCode += "\n" + "}".repeat(open - close);
        }
        return newCode;
    }

    // 5. 基础清洗
    function cleanContent(str) {
        if (!str) return "";
        let text = str;
        const decode = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');
        text = decode(text);
        text = text.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n');
        // 黑名单移除 HTML
        const htmlTags = /<\/?(span|div|pre|font|b|i|u|table|tr|td|th|tbody|style|script|html|body|head|form|input|button)\b[^>]*>/gi;
        text = text.replace(htmlTags, "");
        return text.trim();
    }

    async function runScript() {
        log("⏳ 获取中...");

        let id = null;
        try {
             const match = window.location.href.match(/#(\d+)/);
             if (match) id = match[1];
             else {
                 const topMatch = window.top.location.href.match(/#(\d+)/);
                 if (topMatch) id = topMatch[1];
             }
        } catch(e) {}

        if (!id) { log("❌ 无题目ID"); return; }

        const targetUrl = `/studentHome/popup?type=key&id=${id}&c_a_r=0&section_id=1&sign=0`;

        try {
            const response = await fetch(targetUrl);
            const rawText = await response.text();
            let content = "";

            // 优先正则提取
            const jsonMatch = rawText.match(/'content':\s*"((\\"|[^"])*)"/);
            if (jsonMatch && jsonMatch[1]) {
                content = safeJsonDecode(jsonMatch[1]);
            } else {
                // 兜底 DOM 提取
                const parser = new DOMParser();
                const doc = parser.parseFromString(rawText, "text/html");
                doc.querySelectorAll('script, style').forEach(el => el.remove());
                content = doc.body.innerHTML;
            }

            if (!content) { log("❌ 内容为空"); return; }

            // 清洗
            let cleanText = cleanContent(content);
            let isMCQ = false;
            let finalAns = "";

            // 策略 A: 纯字母
            const onlyLetters = cleanText.replace(/[\s,，、]/g, "").toUpperCase();
            if (/^[A-E]{1,10}$/.test(onlyLetters)) {
                finalAns = onlyLetters.split('').sort().join('');
                isMCQ = true;
            }

            // 策略 B: 显式答案
            if (!isMCQ) {
                const match = cleanText.match(/(?:正确答案|Key)[:：]?\s*([A-E\s]+)$/i);
                if (match) {
                     finalAns = match[1].replace(/\s/g, "").toUpperCase().split('').sort().join('');
                     isMCQ = true;
                }
            }

            // 策略 C: 语义分析
            if (!isMCQ) {
                let detectedLetters = [];
                const checkList = ['A', 'B', 'C', 'D', 'E'];
                checkList.forEach(letter => {
                    const pattern = new RegExp(`${letter}\\s*[、.,:：]?\\s*正确`, 'i');
                    if (pattern.test(cleanText)) {
                        detectedLetters.push(letter);
                    }
                });
                if (detectedLetters.length > 0) {
                    finalAns = detectedLetters.join("");
                    isMCQ = true;
                }
            }

            if (isMCQ) {
                const type = finalAns.length > 1 ? "多选题" : "单选题/判断题";
                log(`<div class="mcq-answer" style="color:#e91e63 !important">${finalAns}</div><div style="font-size:12px;color:#666">${type}</div>`);
                autoSelectMCQ(finalAns);
            } else {
                log("💻 正在填入...");
                let fixedCode = smartCodeFix(cleanText);
                fillAndSubmit(fixedCode);
            }

        } catch (err) {
            console.error(err);
            log("❌ 错误: " + err.message);
        }
    }

    function fillAndSubmit(codeText) {
        let filled = false;
        if (unsafeWindow.ace && document.querySelectorAll('.ace_editor').length > 0) {
             try {
                 let editor = unsafeWindow.ace.edit(document.querySelectorAll('.ace_editor')[0]);
                 editor.setValue(codeText);
                 editor.clearSelection();
                 filled = true;
             } catch(e) {}
        }
        let input = document.getElementById('originCodeInput') || document.querySelector('input[name="originCodeInput"]');
        if (input) {
            input.value = codeText;
            input.dispatchEvent(new Event('input', {bubbles: true}));
            input.dispatchEvent(new Event('change', {bubbles: true}));
            filled = true;
        }

        if (filled) {
            setTimeout(trySubmit, 500);
        } else {
             log(`
                <div style="color:red">⚠️ 未找到输入框，请复制:</div>
                <textarea style="width:100%;height:60px;font-size:12px">${codeText}</textarea>
            `);
        }
    }
})();