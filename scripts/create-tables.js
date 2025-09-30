const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const {
  CreateTableCommand,
  DescribeTableCommand,
  ListTablesCommand,
} = require('@aws-sdk/client-dynamodb');

// Load environment variables
require('dotenv').config({ path: '.env.local' });

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'eu-west-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const tablePrefix = process.env.DYNAMODB_TABLE_PREFIX || 'intherift-dev';

const tables = [
  {
    name: `${tablePrefix}-users`,
    schema: {
      AttributeDefinitions: [
        { AttributeName: 'puuid', AttributeType: 'S' }
      ],
      KeySchema: [
        { AttributeName: 'puuid', KeyType: 'HASH' }
      ],
      BillingMode: 'PAY_PER_REQUEST'
    }
  },
  {
    name: `${tablePrefix}-matches`,
    schema: {
      AttributeDefinitions: [
        { AttributeName: 'puuid', AttributeType: 'S' },
        { AttributeName: 'matchId', AttributeType: 'S' }
      ],
      KeySchema: [
        { AttributeName: 'puuid', KeyType: 'HASH' },
        { AttributeName: 'matchId', KeyType: 'RANGE' }
      ],
      BillingMode: 'PAY_PER_REQUEST'
    }
  },
  {
    name: `${tablePrefix}-match-analytics`,
    schema: {
      AttributeDefinitions: [
        { AttributeName: 'puuid', AttributeType: 'S' },
        { AttributeName: 'period', AttributeType: 'S' }
      ],
      KeySchema: [
        { AttributeName: 'puuid', KeyType: 'HASH' },
        { AttributeName: 'period', KeyType: 'RANGE' }
      ],
      BillingMode: 'PAY_PER_REQUEST'
    }
  },
  {
    name: `${tablePrefix}-sync-jobs`,
    schema: {
      AttributeDefinitions: [
        { AttributeName: 'puuid', AttributeType: 'S' },
        { AttributeName: 'jobId', AttributeType: 'S' }
      ],
      KeySchema: [
        { AttributeName: 'puuid', KeyType: 'HASH' },
        { AttributeName: 'jobId', KeyType: 'RANGE' }
      ],
      BillingMode: 'PAY_PER_REQUEST'
    }
  }
];

async function checkTableExists(tableName) {
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    return true;
  } catch (error) {
    if (error.name === 'ResourceNotFoundException') {
      return false;
    }
    throw error;
  }
}

async function createTable(tableConfig) {
  const { name, schema } = tableConfig;

  console.log(`Creating table: ${name}`);

  try {
    const exists = await checkTableExists(name);
    if (exists) {
      console.log(`✅ Table ${name} already exists`);
      return;
    }

    const command = new CreateTableCommand({
      TableName: name,
      ...schema
    });

    await client.send(command);
    console.log(`✅ Table ${name} created successfully`);
  } catch (error) {
    console.error(`❌ Error creating table ${name}:`, error.message);
    throw error;
  }
}

async function createAllTables() {
  console.log('🚀 Starting DynamoDB table creation...\n');

  try {
    // Test connection first
    console.log('Testing AWS connection...');
    const listCommand = new ListTablesCommand({});
    await client.send(listCommand);
    console.log('✅ AWS connection successful\n');

    // Create each table
    for (const table of tables) {
      await createTable(table);
      // Small delay to avoid throttling
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    console.log('\n🎉 All tables created successfully!');
    console.log('\nCreated tables:');
    tables.forEach(table => {
      console.log(`  - ${table.name}`);
    });

  } catch (error) {
    console.error('\n❌ Error creating tables:', error.message);

    if (error.name === 'UnrecognizedClientException') {
      console.error('💡 Check your AWS credentials in .env.local');
    }
    if (error.name === 'AccessDeniedException') {
      console.error('💡 Your AWS credentials need DynamoDB permissions');
    }

    process.exit(1);
  }
}

createAllTables();