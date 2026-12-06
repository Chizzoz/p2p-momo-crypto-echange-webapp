<?php

namespace App\Http\Controllers;

use App\Models\PaymentMethod;
use App\Services\ChainExplorer;
use App\Models\Transaction;
use App\Models\TransactionPaymentMethod;
use App\Models\TransactionToken;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class TransactionController extends Controller
{
    /**
     * Display a listing of the resource.
     *
     * @return \Illuminate\Http\Response
     */
    public function index()
    {
        $transactions = DB::table('transactions')->leftJoin('users', 'users.id', '=', 'transactions.user_id')->leftJoin('transaction_tokens', 'transactions.id', '=', 'transaction_tokens.transaction_id')->select('transactions.*', 'users.*', 'transaction_tokens.*')->orderBy('transactions.created_at', 'desc')->get();
        $transaction_payment_menthods = TransactionPaymentMethod::all();

        /* pass variables to view */
        $data['transactions'] = $transactions;
        $data['transaction_payment_menthods'] = $transaction_payment_menthods;

        return Inertia::render('Welcome', $data);

    }

    /**
     * Show the form for creating a new resource.
     *
     * @return \Illuminate\Http\Response
     */
    public function create()
    {
        //
    }

    /**
     * Store a newly created resource in storage.
     *
     * @param  \Illuminate\Http\Request  $request
     * @return \Illuminate\Http\Response
     */
    public function store(Request $request)
    {
        // Validation
        $this->validate(
            $request, [
                'transaction_key' => 'required|numeric',
                'transaction_number' => 'required|string',
                'amount' => 'required|numeric',
                'status' => 'nullable|numeric',
                'recipient' => 'nullable|string',
                'tx_hash' => 'nullable|string|regex:/^0x[0-9a-fA-F]{64}$/',
            ]
        );

        $user = auth()->user();

        // Uniqueness is the on-chain transaction_number (bytes32), not transaction_key
        // (keys restart per depositor and can collide with demo/DB-only rows).
        $existing = Transaction::query()
            ->where('transaction_number', $request->transaction_number)
            ->first();

        if ($existing) {
            return response()->json([
                'message' => 'Listing already saved.',
                'transaction' => $existing,
            ]);
        }

        $transaction = new Transaction;
        $transaction->user_id = $user->id;
        $transaction->transaction_key = $request->transaction_key;
        $transaction->transaction_number = $request->transaction_number;
        $transaction->amount = $request->amount;
        $transaction->status = $request->input('status', 0);
        $transaction->recipient = $request->recipient;
        $transaction->chain_tx_hash = ChainExplorer::normalizeHash($request->input('tx_hash'));
        $transaction->save();

        if ($request->filled('momo_payment')) {
            $momo = PaymentMethod::query()
                ->where(function ($query) use ($request) {
                    $query->where('method_slug', $request->momo_payment)
                        ->orWhere('pawapay_provider', $request->momo_payment);
                })
                ->first();

            if ($momo) {
                $transaction_payment_method = new TransactionPaymentMethod;
                $transaction_payment_method->transaction_id = $transaction->id;
                $transaction_payment_method->payment_method_id = $momo->id;
                $transaction_payment_method->save();
            }
        }

        if ($request->boolean('card_payment') || $request->filled('card_payment')) {
            $card = PaymentMethod::query()
                ->where('method_slug', 'card')
                ->first();

            if ($card) {
                $transaction_payment_method = new TransactionPaymentMethod;
                $transaction_payment_method->transaction_id = $transaction->id;
                $transaction_payment_method->payment_method_id = $card->id;
                $transaction_payment_method->save();
            }
        }

        if ($request->filled('token_id')) {
            $currency = strtoupper((string) $request->input('currency', ''));
            if (strlen($currency) !== 3) {
                $user->loadMissing('country.currency');
                $currency = strtoupper((string) ($user->country?->currency?->currency_slug ?? 'ZMW'));
            }

            $transaction_token = new TransactionToken;
            $transaction_token->transaction_id = $transaction->id;
            $transaction_token->token_id = $request->token_id;
            $transaction_token->price = $request->price;
            $transaction_token->currency = strlen($currency) === 3 ? $currency : 'ZMW';
            $transaction_token->save();
        }

        return response()->json($transaction);
    }

    /**
     * Display the specified resource.
     *
     * @param  \App\Models\Transaction  $transaction
     * @return \Illuminate\Http\Response
     */
    public function show(Transaction $transaction)
    {
        //
    }

    /**
     * Show the form for editing the specified resource.
     *
     * @param  \App\Models\Transaction  $transaction
     * @return \Illuminate\Http\Response
     */
    public function edit(Transaction $transaction)
    {
        //
    }

    /**
     * Update the specified resource in storage.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  \App\Models\Transaction  $transaction
     * @return \Illuminate\Http\Response
     */
    public function update(Request $request, Transaction $transaction)
    {
        //
    }

    /**
     * Remove the specified resource from storage.
     *
     * @param  \App\Models\Transaction  $transaction
     * @return \Illuminate\Http\Response
     */
    public function destroy(Transaction $transaction)
    {
        //
    }
}
