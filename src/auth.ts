import { chromium } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';

const AUTH_FILE = path.join(process.cwd(), 'auth.json');
const CONFIG_FILE = path.join(process.cwd(), 'config.json');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function askQuestion(query: string): Promise<string> {
  return new Promise(resolve => rl.question(query, resolve));
}

async function run() {
  console.log("=== Jira MCP Auth Setup ===");
  
  let jiraUrl = '';
  if (fs.existsSync(CONFIG_FILE)) {
    const config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    if (config.jiraUrl) {
      const useSaved = await askQuestion(`Found saved Jira URL: ${config.jiraUrl}. Use this? (y/n): `);
      if (useSaved.toLowerCase() === 'y' || useSaved === '') {
        jiraUrl = config.jiraUrl;
      }
    }
  }

  if (!jiraUrl) {
    jiraUrl = await askQuestion('Enter your Jira Base URL (e.g., https://your-domain.atlassian.net): ');
    // Remove trailing slash if present
    if (jiraUrl.endsWith('/')) {
      jiraUrl = jiraUrl.slice(0, -1);
    }
  }

  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ jiraUrl }, null, 2));

  console.log("Launching browser... Please login to Jira in the opened window.");

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    await page.goto(jiraUrl);
    
    console.log("Waiting for you to login...");
    console.log("Once you see your Jira dashboard, come back here.");
    
    await askQuestion('Press ENTER when you have successfully logged in and can see the dashboard...');

    await context.storageState({ path: AUTH_FILE });
    console.log(`Successfully saved authentication state to ${AUTH_FILE}`);
    console.log(`Saved configuration to ${CONFIG_FILE}`);

  } catch (error) {
    console.error("Error during authentication:", error);
  } finally {
    await browser.close();
    rl.close();
  }
}

run().catch(console.error);
