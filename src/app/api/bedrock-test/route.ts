import { NextRequest, NextResponse } from 'next/server';
import { testBedrockConnection, invokeClaude } from '@/lib/bedrock-service';

export async function GET(request: NextRequest) {
  try {
    console.log('Testing Bedrock connection...');

    const result = await testBedrockConnection();

    if (result.success) {
      return NextResponse.json({
        status: 'success',
        message: result.message,
        response: result.details?.response,
        usage: result.details?.usage,
      });
    } else {
      return NextResponse.json(
        {
          status: 'error',
          message: result.message,
          details: result.details,
        },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Bedrock test error:', error);
    return NextResponse.json(
      {
        status: 'error',
        message: 'Failed to test Bedrock connection',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { prompt, systemPrompt, temperature, maxTokens } = body;

    if (!prompt) {
      return NextResponse.json(
        { error: 'Prompt is required' },
        { status: 400 }
      );
    }

    console.log('Invoking Claude with custom prompt...');

    const response = await invokeClaude(prompt, {
      systemPrompt,
      temperature: temperature || 0.7,
      maxTokens: maxTokens || 2048,
    });

    return NextResponse.json({
      status: 'success',
      response: response.text,
      usage: response.usage,
    });
  } catch (error) {
    console.error('Bedrock invoke error:', error);
    return NextResponse.json(
      {
        status: 'error',
        message: 'Failed to invoke Claude',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}