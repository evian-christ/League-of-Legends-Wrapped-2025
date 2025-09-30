import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  QueryCommand,
  UpdateCommand,
  DeleteCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';

// Initialize DynamoDB client
const client = new DynamoDBClient({
  region: process.env.AWS_REGION || 'eu-west-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
  },
});

export const docClient = DynamoDBDocumentClient.from(client);

// Get table name with prefix
export function getTableName(tableName: string): string {
  const prefix = process.env.DYNAMODB_TABLE_PREFIX || 'rift-rewind-dev';
  return `${prefix}-${tableName}`;
}

// Generic DynamoDB operations
export class DynamoDBService {
  static async put(tableName: string, item: any): Promise<void> {
    await docClient.send(new PutCommand({
      TableName: getTableName(tableName),
      Item: item,
    }));
  }

  static async get<T>(tableName: string, key: any): Promise<T | null> {
    const result = await docClient.send(new GetCommand({
      TableName: getTableName(tableName),
      Key: key,
    }));
    return result.Item as T | null;
  }

  static async query<T>(
    tableName: string,
    keyConditionExpression: string,
    expressionAttributeValues: any,
    indexName?: string,
    limit?: number,
    scanIndexForward?: boolean,
    expressionAttributeNames?: any
  ): Promise<T[]> {
    const result = await docClient.send(new QueryCommand({
      TableName: getTableName(tableName),
      KeyConditionExpression: keyConditionExpression,
      ExpressionAttributeValues: expressionAttributeValues,
      IndexName: indexName,
      Limit: limit,
      ScanIndexForward: scanIndexForward,
      ExpressionAttributeNames: expressionAttributeNames,
    }));
    return result.Items as T[] || [];
  }

  static async update(
    tableName: string,
    key: any,
    updateExpression: string,
    expressionAttributeValues: any,
    expressionAttributeNames?: any
  ): Promise<void> {
    await docClient.send(new UpdateCommand({
      TableName: getTableName(tableName),
      Key: key,
      UpdateExpression: updateExpression,
      ExpressionAttributeValues: expressionAttributeValues,
      ExpressionAttributeNames: expressionAttributeNames,
    }));
  }

  static async delete(tableName: string, key: any): Promise<void> {
    await docClient.send(new DeleteCommand({
      TableName: getTableName(tableName),
      Key: key,
    }));
  }

  static async scan<T>(
    tableName: string,
    filterExpression?: string,
    expressionAttributeValues?: any,
    expressionAttributeNames?: any,
    limit?: number
  ): Promise<T[]> {
    const result = await docClient.send(new ScanCommand({
      TableName: getTableName(tableName),
      FilterExpression: filterExpression,
      ExpressionAttributeValues: expressionAttributeValues,
      ExpressionAttributeNames: expressionAttributeNames,
      Limit: limit,
    }));
    return result.Items as T[] || [];
  }

  // Batch write operations (for bulk inserts)
  static async batchWrite(tableName: string, items: any[]): Promise<void> {
    const BATCH_SIZE = 25; // DynamoDB batch limit

    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      const putRequests = batch.map(item => ({
        PutRequest: { Item: item }
      }));

      const { BatchWriteCommand } = await import('@aws-sdk/lib-dynamodb');
      await docClient.send(new BatchWriteCommand({
        RequestItems: {
          [getTableName(tableName)]: putRequests
        }
      }));
    }
  }
}