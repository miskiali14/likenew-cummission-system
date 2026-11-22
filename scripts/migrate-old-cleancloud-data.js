// One-time: restores the CleanCloudCustomerIndex + CleanCloudLoyalty data
// (backed up to JSON before those tables were dropped) into the new
// consolidated CleanCloudCustomer model. Safe to re-run (upsert).
//
// Run with: node scripts/migrate-old-cleancloud-data.js <path-to-backup.json>

import prisma from '../lib/prisma.js';
import fs from 'fs';

async function main() {
  const backupPath = process.argv[2];
  if (!backupPath) throw new Error('Usage: node scripts/migrate-old-cleancloud-data.js <backup.json>');

  const { index, loyalty } = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  const loyaltyByCustomerId = new Map(loyalty.map((l) => [l.customerID, l.points]));

  let count = 0;
  for (const row of index) {
    await prisma.cleanCloudCustomer.upsert({
      where: { cleanCloudId: row.customerID },
      create: {
        cleanCloudId: row.customerID,
        phone: row.phone,
        name: row.name,
        pointsPushed: loyaltyByCustomerId.get(row.customerID) || 0,
      },
      update: {
        phone: row.phone,
        name: row.name,
      },
    });
    count++;
    if (count % 1000 === 0) console.log(`${count}/${index.length}...`);
  }

  console.log(`Restored ${count} customers into CleanCloudCustomer.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
