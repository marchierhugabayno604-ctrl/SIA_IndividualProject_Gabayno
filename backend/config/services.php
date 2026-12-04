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

    'hr_api' => [
        'url' => env('HR_API_URL', 'http://18.219.244.186/api/employees'),
        'timeout' => (int) env('HR_API_TIMEOUT', 8),
    ],

    'kasirku' => [
        'url'           => env('KASIRKU_API_URL', 'https://52.62.97.124/api/v1/ordering/orders/completed'),
        'token'         => env('KASIRKU_API_TOKEN', ''),
        'timeout'       => (int) env('KASIRKU_API_TIMEOUT', 10),
        'verify_ssl'    => filter_var(env('KASIRKU_VERIFY_SSL', false), FILTER_VALIDATE_BOOLEAN),
        'min_order_id'  => (int) env('KASIRKU_MIN_ORDER_ID', 6),
        'sync_start_at' => env('KASIRKU_SYNC_START_AT'),
        'dry_run'       => filter_var(env('KASIRKU_DRY_RUN', true), FILTER_VALIDATE_BOOLEAN),
    ],

    'laracarte' => [
        'url'                => env('LARACARTE_API_URL', 'http://18.219.244.186:8080/api/v1/transactions'),
        'token'              => env('LARACARTE_API_TOKEN', ''),
        'timeout'            => (int) env('LARACARTE_API_TIMEOUT', 10),
        'min_transaction_id' => (int) env('LARACARTE_MIN_TRANSACTION_ID', 0),
        'dry_run'            => filter_var(env('LARACARTE_DRY_RUN', true), FILTER_VALIDATE_BOOLEAN),
    ],

];
