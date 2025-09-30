const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');

// Load environment variables
require('dotenv').config({ path: '.env.local' });

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'eu-west-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const docClient = DynamoDBDocumentClient.from(client);
const tablePrefix = process.env.DYNAMODB_TABLE_PREFIX || 'intherift-dev';

async function checkTableData(tableName) {
  try {
    console.log(`\n📋 Checking ${tableName}:`);

    const command = new ScanCommand({
      TableName: `${tablePrefix}-${tableName}`,
      Limit: 5, // Only get first 5 items
    });

    const result = await docClient.send(command);

    if (result.Items && result.Items.length > 0) {
      console.log(`✅ Found ${result.Count} items (showing first ${Math.min(result.Items.length, 5)}):`);
      result.Items.forEach((item, index) => {
        console.log(`\n  Item ${index + 1}:`);

        if (tableName === 'users') {
          console.log(`    - gameName: ${item.gameName}#${item.tagLine}`);
          console.log(`    - summonerLevel: ${item.summonerLevel}`);
          console.log(`    - totalMatches: ${item.totalMatches}`);
          console.log(`    - isActive: ${item.isActive}`);
          console.log(`    - lastUpdated: ${item.lastUpdated}`);
        } else if (tableName === 'sync-jobs') {
          console.log(`    - jobId: ${item.jobId}`);
          console.log(`    - status: ${item.status}`);
          console.log(`    - jobType: ${item.jobType}`);
          console.log(`    - processed: ${item.processed}`);
          console.log(`    - errors: ${item.errors?.length || 0} errors`);
          if (item.errors?.length > 0) {
            console.log(`    - latest error: ${item.errors[item.errors.length - 1]}`);
          }
        } else if (tableName === 'matches') {
          console.log(`    - matchId: ${item.matchId}`);
          console.log(`    - champion: ${item.participant?.championName}`);
          console.log(`    - result: ${item.participant?.win ? 'WIN' : 'LOSS'}`);
          console.log(`    - KDA: ${item.participant?.kills}/${item.participant?.deaths}/${item.participant?.assists}`);
        } else if (tableName === 'match-analytics') {
          console.log(`    - period: ${item.period}`);
          console.log(`    - totalMatches: ${item.totalMatches}`);
          console.log(`    - winRate: ${item.winRate}%`);
          console.log(`    - avgKDA: ${item.averageKDA?.kills}/${item.averageKDA?.deaths}/${item.averageKDA?.assists}`);
        } else {
          console.log('    ', JSON.stringify(item, null, 2));
        }
      });

      if (result.Count > result.Items.length) {
        console.log(`    ... and ${result.Count - result.Items.length} more items`);
      }
    } else {
      console.log('❌ No items found');
    }
  } catch (error) {
    console.error(`❌ Error checking ${tableName}:`, error.message);
  }
}

async function checkAllData() {
  console.log('🔍 Checking DynamoDB data...\n');

  const tables = ['users', 'sync-jobs', 'matches', 'match-analytics'];

  for (const table of tables) {
    await checkTableData(table);
  }

  console.log('\n✨ Data check complete!');
}

checkAllData();