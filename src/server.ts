import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { chromium, Browser } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';

const AUTH_FILE = path.join(process.cwd(), 'auth.json');
const CONFIG_FILE = path.join(process.cwd(), 'config.json');

class Jirex {
  private browser: Browser | null = null;
  private jiraUrl: string = '';

  async initialize() {
    if (!fs.existsSync(CONFIG_FILE)) {
      throw new Error("Configuration file not found. Please run 'npm run auth' first.");
    }
    const config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    this.jiraUrl = config.jiraUrl;

    if (!fs.existsSync(AUTH_FILE)) {
      throw new Error("Authentication file not found. Please run 'npm run auth' first.");
    }

    this.browser = await chromium.launch({ 
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'] 
    });
    console.error("Jirex initialized.");
  }

  async readTicket(ticketKey: string): Promise<string> {
    if (!this.browser) {
      await this.initialize();
    }

    if (!this.browser) throw new Error("Browser failed to initialize");

    const context = await this.browser.newContext({
      storageState: AUTH_FILE
    });
    
    const page = await context.newPage();
    
    try {
      const targetUrl = `${this.jiraUrl}/browse/${ticketKey}`;
      await page.goto(targetUrl);

      try {
        await page.waitForSelector('[data-testid="issue.views.issue-base.foundation.summary.heading"]', { timeout: 30000 });
      } catch (e) {
        const title = await page.title();
        if (title.includes("Log in") || page.url().includes("login")) {
          throw new Error("Session expired. Please run 'npm run auth' to refresh authentication.");
        }
        throw new Error(`Failed to load ticket ${ticketKey}. Timeout waiting for content.`);
      }

      const summary = await page.textContent('[data-testid="issue.views.issue-base.foundation.summary.heading"]');
      
      let description = "No description";
      const descSelector = '[data-testid="issue.views.issue-base.foundation.description"]';
      if (await page.isVisible(descSelector)) {
        description = await page.innerText(descSelector);
      }

      let status = "Unknown";
      const statusSelector = '[data-testid="issue.views.issue-base.context.status-and-approvals.status.status-button"]';
      if (await page.isVisible(statusSelector)) {
        status = await page.innerText(statusSelector);
      }

      let assignee = "Unassigned";
      const assigneeSelector = '[data-testid="issue.views.issue-base.context.field.assignee"]';
      if (await page.isVisible(assigneeSelector)) {
        assignee = await page.innerText(assigneeSelector);
      } else {
        try {
          const assigneeLocator = page.getByRole('button', { name: /Assignee/ });
          if (await assigneeLocator.count() > 0) {
            assignee = (await assigneeLocator.first().textContent()) || "Unassigned";
          }
        } catch (e) { }
      }

      let reporter = "Unknown";
      const reporterSelector = '[data-testid="issue.views.issue-base.context.field.reporter"]';
      if (await page.isVisible(reporterSelector)) {
        reporter = await page.innerText(reporterSelector);
      } else {
         try {
          const reporterLocator = page.getByRole('button', { name: /Reporter/ });
          if (await reporterLocator.count() > 0) {
            reporter = (await reporterLocator.first().textContent()) || "Unknown";
          }
        } catch (e) { }
      }

      let commentsText = "";
      try {
        const commentListSelector = '[data-testid="issue.activity.comment-list"]';
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(1000); 

        const commentBodies = await page.locator('[data-testid$="comment.body"]').all();
        
        if (commentBodies.length > 0) {
           commentsText = "\n## Recent Comments\n";
           const recentComments = commentBodies.slice(-5);
           
           for (const body of recentComments) {
             const text = await body.innerText();
             commentsText += `\n---\n${text}\n`;
           }
        }
      } catch (e) {
        commentsText = "\n(No comments found or failed to load comments)";
      }

      return `# ${ticketKey}: ${summary?.trim()}
**Status:** ${status}
**Assignee:** ${assignee}
**Reporter:** ${reporter}
**URL:** ${targetUrl}

## Description
${description}

${commentsText}
`;

    } catch (error) {
      console.error(`Error reading ticket ${ticketKey}:`, error);
      throw error;
    } finally {
      await context.close();
    }
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
    }
  }
}

async function main() {
  const server = new McpServer({
    name: "jirex",
    version: "1.0.0"
  });

  const jirex = new Jirex();

  process.on('SIGINT', async () => {
    await jirex.close();
    process.exit(0);
  });

  server.tool(
    "read_ticket",
    "Read a Jira ticket by its key (e.g. PROJ-123) using a headless browser.",
    {
      ticket_key: z.string().describe("The Jira ticket key (e.g. PROJ-123)")
    },
    async ({ ticket_key }) => {
      try {
        const content = await jirex.readTicket(ticket_key);
        return {
          content: [
            {
              type: "text",
              text: content
            }
          ]
        };
      } catch (error: any) {
        return {
          content: [
            {
              type: "text",
              text: `Error reading ticket: ${error.message}`
            }
          ],
          isError: true
        };
      }
    }
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Jirex MCP Server running on stdio");
}

main().catch(console.error);
