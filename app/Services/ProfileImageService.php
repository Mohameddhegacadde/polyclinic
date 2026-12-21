<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Http\UploadedFile;

/**
 * Stores user profile pictures in public/upload/profile_images (the starter kit's folder).
 * Each upload gets a new file name so browsers never show a cached old picture.
 */
class ProfileImageService
{
    private const DIR = 'upload/profile_images';

    public function store(User $user, UploadedFile $file): string
    {
        $dir = public_path(self::DIR);
        if (!is_dir($dir)) {
            mkdir($dir, 0755, true);
        }

        $filename = $user->id . '-' . time() . '.' . strtolower($file->extension() ?: 'jpg');
        $file->move($dir, $filename);

        $this->deleteFile($user->profile_image);
        $user->profile_image = '/' . self::DIR . '/' . $filename;
        $user->save();

        return $user->profile_image;
    }

    public function remove(User $user): void
    {
        $this->deleteFile($user->profile_image);
        $user->profile_image = null;
        $user->save();
    }

    /** Deletes a previous picture, but only one inside our own upload folder. */
    private function deleteFile(?string $path): void
    {
        if (!$path || !str_starts_with($path, '/' . self::DIR . '/')) {
            return;
        }
        $full = public_path(ltrim($path, '/'));
        if (is_file($full)) {
            @unlink($full);
        }
    }
}
