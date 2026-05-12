/* MIT License
 *
 * Copyright (c) 2025 Mike Chambers
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

const app = require("premierepro");
const constants = require("premierepro").Constants;
const core = require("./core");

// ---------------------------------------------------------------------------
// FORK ADDITION (creator-mcp, 2026-05-07): generic `eval` action.
//
// Lets the bridge run arbitrary JS inside the UXP plugin so creator-mcp can
// ship Premiere features without round-tripping every one through an upstream
// PR. See adb-mcp/FORK_NOTES.md.
//
// The script receives two bound parameters:
//   - app       : the `premierepro` module (Project, SequenceEditor, etc.)
//   - constants : `premierepro.Constants` (ExportType, BlendMode, etc.)
//
// The script body runs inside an async function, so `await` is supported.
// The script's return value is serialized straight onto the response packet —
// it MUST be a JSON-serializable value (plain object / array / number /
// string / boolean / null). Returning a Premiere SDK object (Project,
// Sequence, etc.) directly will fail to serialize; reduce to plain data
// first.
//
// Safety: the bridge has no auth; anyone who can reach :3001 can run code
// inside Premiere. Same risk model as the existing ExtendScript escape
// hatch on the AE/Illustrator plugins. Don't expose the proxy to untrusted
// networks. Bind to 127.0.0.1.
// ---------------------------------------------------------------------------
const evalScript = async (command) => {
    const opts = command.options || {};
    const script = opts.script;
    if (typeof script !== "string" || !script.trim()) {
        throw new Error("eval: options.script must be a non-empty string");
    }
    const AsyncFn = (async () => {}).constructor;
    let fn;
    try {
        fn = new AsyncFn("app", "constants", script);
    } catch (parseErr) {
        throw new Error("eval: script parse error: " + parseErr.message);
    }
    return await fn(app, constants);
};

const getProjectInfo = async () => {
    let project = await app.Project.getActiveProject()

    const name = project.name;
    const path = project.path;
    const id = project.guid.toString();

    const items = await getProjectContentInfo()

    return {
        name,
        path,
        id,
        items
    }

}
/*
const getProjectContentInfo2 = async () => {
    let project = await app.Project.getActiveProject()

    let root = await project.getRootItem()
    let items = await root.getItems()
    
    let out = []
    for(const item of items) {
        console.log(item)

        const b = app.FolderItem.cast(item)
        
        const isBin = b != undefined

        //todo: it would be good to get more data / info here
        out.push({name:item.name})
    }

    return out
}
    */

const getProjectContentInfo = async () => {
    let project = await app.Project.getActiveProject()
    let root = await project.getRootItem()
    
    const processItems = async (parentItem) => {
        let items = await parentItem.getItems()
        let out = []
        
        for(const item of items) {
            console.log(item)
            
            const folderItem = app.FolderItem.cast(item)
            const isBin = folderItem != undefined
            
            let itemData = {
                name: item.name,
                type: isBin ? 'bin' : 'projectItem'
            }
            
            // If it's a bin/folder, recursively get its contents
            if (isBin) {
                itemData.items = await processItems(folderItem)
            }
            
            out.push(itemData)
        }
        
        return out
    }
    
    return await processItems(root)
}

const parseAndRouteCommand = async (command) => {
    let action = command.action;

    let f = commandHandlers[action];

    if (typeof f !== "function") {
        throw new Error(`Unknown Command: ${action}`);
    }

    console.log(f.name)
    return f(command);
};



const checkRequiresActiveProject = async (command) => {
    if (!requiresActiveProject(command)) {
        return;
    }

    let project = await app.Project.getActiveProject()
    if (!project) {
        throw new Error(
            `${command.action} : Requires an open Premiere Project`
        );
    }
};

const requiresActiveProject = (command) => {
    // FORK ADDITION (creator-mcp): `eval` is the caller's responsibility —
    // the script may legitimately operate without a project (e.g. open one).
    return !["createProject", "openProject", "eval"].includes(command.action);
};

const commandHandlers = {
    ...core.commandHandlers,
    // FORK ADDITION (creator-mcp): generic JS eval escape hatch.
    eval: evalScript,
};

module.exports = {
    getProjectInfo,
    checkRequiresActiveProject,
    parseAndRouteCommand
};
