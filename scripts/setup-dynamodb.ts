import {
  DynamoDBClient,
  CreateTableCommand,
  DescribeTableCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-dynamodb';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'eu-north-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

const tablePrefix = process.env.DYNAMODB_TABLE_PREFIX || 'intherift-dev';

const tables = [
  {
    name: `${tablePrefix}-users`,
    schema: {
      AttributeDefinitions: [
        { AttributeName: 'puuid', AttributeType: 'S' },
        { AttributeName: 'region', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'puuid', KeyType: 'HASH' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: 'region-index',
          KeySchema: [
            { AttributeName: 'region', KeyType: 'HASH' },
            { AttributeName: 'puuid', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
          ProvisionedThroughput: {
            ReadCapacityUnits: 5,
            WriteCapacityUnits: 5,
          },
        },
      ],
      BillingMode: 'PROVISIONED',
      ProvisionedThroughput: {
        ReadCapacityUnits: 5,
        WriteCapacityUnits: 5,
      },
    },
  },
  {
    name: `${tablePrefix}-matches`,
    schema: {
      AttributeDefinitions: [
        { AttributeName: 'matchId', AttributeType: 'S' },
        { AttributeName: 'puuid', AttributeType: 'S' },
        { AttributeName: 'gameCreation', AttributeType: 'N' },
      ],
      KeySchema: [
        { AttributeName: 'matchId', KeyType: 'HASH' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: 'puuid-gameCreation-index',
          KeySchema: [
            { AttributeName: 'puuid', KeyType: 'HASH' },
            { AttributeName: 'gameCreation', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
          ProvisionedThroughput: {
            ReadCapacityUnits: 5,
            WriteCapacityUnits: 5,
          },
        },
      ],
      BillingMode: 'PROVISIONED',
      ProvisionedThroughput: {
        ReadCapacityUnits: 5,
        WriteCapacityUnits: 5,
      },
    },
  },
  {
    name: `${tablePrefix}-analytics`,
    schema: {
      AttributeDefinitions: [
        { AttributeName: 'puuid', AttributeType: 'S' },
        { AttributeName: 'period', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'puuid', KeyType: 'HASH' },
        { AttributeName: 'period', KeyType: 'RANGE' },
      ],
      BillingMode: 'PROVISIONED',
      ProvisionedThroughput: {
        ReadCapacityUnits: 5,
        WriteCapacityUnits: 5,
      },
    },
  },
  {
    name: `${tablePrefix}-sync-jobs`,
    schema: {
      AttributeDefinitions: [
        { AttributeName: 'jobId', AttributeType: 'S' },
        { AttributeName: 'puuid', AttributeType: 'S' },
        { AttributeName: 'createdAt', AttributeType: 'N' },
      ],
      KeySchema: [
        { AttributeName: 'jobId', KeyType: 'HASH' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: 'puuid-createdAt-index',
          KeySchema: [
            { AttributeName: 'puuid', KeyType: 'HASH' },
            { AttributeName: 'createdAt', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
          ProvisionedThroughput: {
            ReadCapacityUnits: 5,
            WriteCapacityUnits: 5,
          },
        },
      ],
      BillingMode: 'PROVISIONED',
      ProvisionedThroughput: {
        ReadCapacityUnits: 5,
        WriteCapacityUnits: 5,
      },
    },
  },
];

async function tableExists(tableName: string): Promise<boolean> {
  try {
    await client.send(new DescribeTableCommand({ TableName: tableName }));
    return true;
  } catch (error) {
    if (error instanceof ResourceNotFoundException) {
      return false;
    }
    throw error;
  }
}

async function createTable(tableName: string, schema: any) {
  console.log(`Creating table: ${tableName}...`);

  try {
    await client.send(
      new CreateTableCommand({
        TableName: tableName,
        ...schema,
      })
    );
    console.log(`✅ Table ${tableName} created successfully`);
  } catch (error) {
    console.error(`❌ Error creating table ${tableName}:`, error);
    throw error;
  }
}

async function setupTables() {
  console.log('🚀 Starting DynamoDB table setup...\n');
  console.log(`Table prefix: ${tablePrefix}`);
  console.log(`Region: ${process.env.AWS_REGION}\n`);

  for (const table of tables) {
    const exists = await tableExists(table.name);

    if (exists) {
      console.log(`⏭️  Table ${table.name} already exists, skipping...`);
    } else {
      await createTable(table.name, table.schema);
    }
  }

  console.log('\n✨ DynamoDB setup complete!');
}

setupTables().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});