<?php

namespace App\Providers;

use Illuminate\Support\ServiceProvider;
use Illuminate\Contracts\Debug\ExceptionHandler;
use App\Exceptions\Handler;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        // Bind our custom exception handler
        $this->app->singleton(ExceptionHandler::class, Handler::class);

        $this->ignorePhp9ForwardCompatibilityWarnings();
    }

    /**
     * PHP 8.6 compatibility shim (local XAMPP ships PHP 8.6; Laravel 12 targets 8.2–8.4).
     *
     * PHP 8.6 raises an E_WARNING ("... is missing the create_sid() method which will be
     * required in PHP 9.0") when Laravel's session handler classes are loaded. Laravel turns
     * every warning into an exception, so each request failed. Only that specific
     * forward-compatibility notice is ignored; every other warning is still raised.
     * Remove this once the project runs on PHP 8.4 or a Laravel release that supports 8.6.
     */
    private function ignorePhp9ForwardCompatibilityWarnings(): void
    {
        if (PHP_VERSION_ID < 80600) {
            return;
        }

        $previous = set_error_handler(null);
        set_error_handler(function (int $level, string $message, string $file = '', int $line = 0) use (&$previous) {
            if ($level === E_WARNING && str_contains($message, 'which will be required in PHP 9.0')) {
                return true;
            }

            return $previous ? $previous($level, $message, $file, $line) : false;
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        //
    }
}
