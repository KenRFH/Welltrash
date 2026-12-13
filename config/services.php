<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */
    'google' => [
    'client_id' => env('GOOGLE_CLIENT_ID'),
    'client_secret' => env('GOOGLE_CLIENT_SECRET'),
    'redirect' => env('GOOGLE_REDIRECT_URI'),
    ],


    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'spreadsheet' => [
    'api_key' => env('SPREADSHEET_API_KEY'),
],

    'fonnte' => [
        'token' => env('FONNTE_TOKEN'),
        'url'   => 'https://api.fonnte.com/send',
    ],

    // Firebase Cloud Messaging (push). The service account key is a secret: keep it out of git and public/.
    'fcm' => [
        'credentials' => env('FIREBASE_CREDENTIALS', storage_path('app/private/firebase-service-account.json')),
    ],

    // Clock-in/out must happen within radius_m metres of this point (office / fleet pool). 0 turns the check off.
    'attendance' => [
        'lat'      => (float) env('ATTENDANCE_LAT', -8.165437826780188),
        'lng'      => (float) env('ATTENDANCE_LNG', 113.72784791097219),
        'radius_m' => (float) env('ATTENDANCE_RADIUS_M', 5000), // CleanUP crew only; management has no radius
    ],

    // finance.welltrash.com: Div. MDU sales are pushed there as revenue (same key as WELLTRASH_API_KEY over there).
    'finance' => [
        'url'     => rtrim((string) env('FINANCE_API_URL', ''), '/'),
        'api_key' => env('FINANCE_API_KEY', ''),
    ],

    'hris' => [
        'url'     => rtrim(env('HRIS_API_URL', 'http://127.0.0.1:8000'), '/'),
        'api_key' => env('HRIS_API_KEY', ''),
    ],

];

