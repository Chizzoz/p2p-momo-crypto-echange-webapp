<?php

namespace App\Services;

use App\Models\Transaction;
use App\Models\User;
use Illuminate\Validation\ValidationException;

class BuyRequestService
{
    /**
     * Buyer declares intent. The seller still has to reserve the listing on-chain.
     */
    public function declare(User $user, Transaction $listing, string $buyer): Transaction
    {
        if (! $user->hasBoundMomoAccount()) {
            throw ValidationException::withMessages([
                'buyer' => 'Bind your mobile money profile before buying.',
            ]);
        }

        if (strtolower((string) $user->eth_address) !== strtolower($buyer)) {
            throw ValidationException::withMessages([
                'buyer' => 'Buyer address must match your connected wallet.',
            ]);
        }

        if ((int) $listing->status !== 0) {
            throw ValidationException::withMessages([
                'buyer' => 'This listing is not open for purchase.',
            ]);
        }

        if ($listing->user_id === $user->id) {
            throw ValidationException::withMessages([
                'buyer' => 'You cannot buy your own listing.',
            ]);
        }

        $listing->update([
            'reserved_buyer' => $buyer,
        ]);
        $listing->refresh();

        return $listing;
    }
}
