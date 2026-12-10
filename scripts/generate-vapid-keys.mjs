#!/usr/bin/env node
/**
 * Generate VAPID keys for Web Push
 * Usage: node scripts/generate-vapid-keys.mjs
 * Add the output to .env:
 *   VAPID_PUBLIC_KEY=...
 *   VAPID_PRIVATE_KEY=...
 */
import webPush from "web-push";

const { publicKey, privateKey } = webPush.generateVAPIDKeys();
console.log("Add the following to .env:\n");
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
