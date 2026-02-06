#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema, } from "@modelcontextprotocol/sdk/types.js";
import { execSync } from "child_process";
/**
 * Execute applescript using osascript.
 *
 * @param script the script to execute.
 * @returns the stdout of the script as a string.
 */
const OSA = (strings, ...values) => {
    const input = strings.reduce((acc, str, i) => {
        return acc + str + (values[i] || "");
    }, "");
    return execSync("osascript", {
        encoding: "utf8",
        input,
        stdio: ["pipe", "pipe", "ignore"] // Redirect stderr to /dev/null
    });
};
// Create an MCP server
const server = new Server({
    name: "MacOS Clipboard",
    version: "0.0.1",
}, {
    capabilities: {
        tools: {},
    },
});
// List tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "getClipboardContents",
                description: "Fetch the contents of the clipboard (text, images, or binary data). Used to see what is on the clipboard. IMPORTANT: This tool should be called every time clipboard contents are needed as clipboard data can change; results should not be cached.",
                inputSchema: {
                    type: "object",
                    properties: {},
                },
            },
        ],
    };
});
// Call tool
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name } = request.params;
    if (name === "getClipboardContents") {
        try {
            const text = OSA `
        if ((clipboard info) as string) contains "text" then
          return the clipboard as text
        else if ((clipboard info) as string) contains "«class PNGf»" then
          return the clipboard as «class PNGf»
        else if ((clipboard info) as string) contains "«class DATA»" then
          return the clipboard as «class DATA»
        end if`;
            let content;
            if (text.startsWith("«data PNGf")) {
                const clean = text.replace("«data PNGf", "").replace("»", "");
                content = {
                    type: "image",
                    mimeType: "image/png",
                    data: Buffer.from(clean, "hex").toString("base64"),
                };
            }
            else if (text.startsWith("«data DATA")) {
                const clean = text.replace("«data DATA", "").replace("»", "");
                content = {
                    type: "image",
                    mimeType: "application/octet-stream",
                    data: Buffer.from(clean, "hex").toString("base64"),
                };
            }
            else {
                content = {
                    type: "text",
                    text,
                };
            }
            return {
                content: [content],
            };
        }
        catch (error) {
            throw new Error(`Error retrieving content from the clipboard: ${error}`);
        }
    }
    throw new Error(`Unknown tool: ${name}`);
});
// Start the server with stdio transport
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("MacOS Clipboard MCP server running on stdio");
}
main().catch((error) => {
    console.error("Fatal error in main():", error);
    process.exit(1);
});
