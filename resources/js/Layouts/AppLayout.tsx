import { router } from '@inertiajs/react';
import { Link, Head } from '@inertiajs/react';
import classNames from 'classnames';
import React, { ReactNode, useEffect, useState } from 'react';
import useRoute from '@/Hooks/useRoute';
import useTypedPage from '@/Hooks/useTypedPage';
import ApplicationMark from '@/Components/ApplicationMark';
import Banner from '@/Components/Banner';
import Dropdown from '@/Components/Dropdown';
import DropdownLink from '@/Components/DropdownLink';
import NavLink from '@/Components/NavLink';
import ResponsiveNavLink from '@/Components/ResponsiveNavLink';
import { Team } from '@/types';
import AssistantDock from '@/Components/AssistantDock';
import { useEnsProfile } from '@/Components/EnsAddress';
import MetamaskButton from '@/Components/MetamaskButton';
import axios from 'axios';
import GenericModal from '@/Components/GenericModal';
import { BsCashCoin } from "react-icons/bs";
import CreateMoMoOfferModal from '@/Components/CreateMoMoOfferModal';
import CreateTransactionModal from '@/Components/CreateTransactionModal';
import {
    ensureSepoliaChain,
    getBrowserProvider,
    getEmpiyaP2P,
} from '@/lib/contracts';
import { formatUsdt } from '@/lib/units';

declare let window: any;

type Props = {
    title: string;
    renderHeader?(): JSX.Element;
    children({ }): ReactNode;
}

export type TransactionProp = {
    _token: any,
    transaction_key: number;
    transaction_number: string;
    amount: number;
    status: number;
    recipient: string;
    momo_payment: string;
    token_id: number;
    price: number;
}

export default function AppLayout({
    title,
    renderHeader,
    children,
}: Props) {
    const page = useTypedPage();
    const route = useRoute();
    const [modal, setModal] = useState<boolean>(false);
    const [dialogOpen, setDialogOpen] = useState<boolean>(false);
    const [dialogTitle, setDialogTitle] = useState<string>("");
    const [dialogMessage, setDialogMessage] = useState<string>("");
    const [walletAddress, setWalletAddress] = useState<string>("");
    const [createTransactionModalOpen, setCreateTransactionModalOpen] = useState<boolean>(false);
    const [createMoMoOfferModalOpen, setCreateMoMoOfferModalOpen] = useState<boolean>(false);
    const [user, setUser] = useState(page.props.user);
    const accountEns = useEnsProfile(user?.eth_address);
    const [showingNavigationDropdown, setShowingNavigationDropdown] =
        useState(false);

    function switchToTeam(e: React.FormEvent, team: Team) {
        e.preventDefault();
        router.put(
            route('current-team.update'),
            {
                team_id: team.id,
            },
            {
                preserveState: false,
            },
        );
    }

    const loginWithMetamask = async () => {
        if (typeof window.ethereum !== 'undefined') {
            const web3Provider = getBrowserProvider();
            await ensureSepoliaChain();

            const message = (await axios.get(route('metamask.signature'))).data;
            console.log(message);

            const [address] = await web3Provider.send("eth_requestAccounts", []);
            setWalletAddress(address);
            console.log(address);

            const signature = await web3Provider.getSigner().signMessage(message);
            console.log(signature);

            try {
                const { status } = await axios.post(route('metamask.authenticate'), {
                    'address': address,
                    'signature': signature,
                });
                if (status == 200) {
                    window.location = route('dashboard');
                }
            } catch (e: any) {
                console.error(e);
                let errorMessage: string = e.message;
                if (errorMessage.includes('500')) {
                    setDialogTitle('Metamask Connect Error!');
                    setDialogMessage('The address you are trying to connect is already linked to another user.');
                    setDialogOpen(true);
                }
            }

        } else {
            setModal(true);
        }
    }

    const getTransactions = async () => {
        try {
            const web3Provider = getBrowserProvider();
            await ensureSepoliaChain();
            const [address] = await web3Provider.send("eth_requestAccounts", []);
            setWalletAddress(address);

            const empiyaP2PContract = getEmpiyaP2P(web3Provider.getSigner());
            const balance = await empiyaP2PContract.getUserBalance();
            console.log('escrow USDT balance', formatUsdt(balance));

            const txs = await empiyaP2PContract.getUserTransactions();
            console.log('user transactions', txs);
        } catch (error) {
            console.error('getTransactions failed', error);
        }
    }

    const openCreateTransactionModal = () => {
        setCreateTransactionModalOpen(true);
    }

    function logout(e: React.FormEvent) {
        e.preventDefault();
        router.post(route('logout'));
    }

    return (
        <div className="flex flex-col min-h-screen">
            <Head title={title} />

            <Banner />

            <div className="bg-gray-100">
                <nav className="bg-white border-b border-gray-100">
                    {/* <!-- Primary Navigation Menu --> */}
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex justify-between h-16">
                            <div className="flex">
                                {/* <!-- Logo --> */}
                                <div className="flex-shrink-0 flex items-center">
                                    <Link href={route('dashboard')}>
                                        <ApplicationMark className="block h-9 w-auto" />
                                    </Link>
                                </div>

                                {/* <!-- Navigation Links --> */}
                                <div className="hidden space-x-8 sm:-my-px sm:ml-10 sm:flex">
                                    <NavLink
                                        href={route('home')}
                                        active={route().current('home')}
                                    >
                                        Home
                                    </NavLink>
                                </div>

                                <div className="hidden space-x-8 sm:-my-px sm:ml-10 sm:flex">
                                    <NavLink
                                        href={route('dashboard')}
                                        active={route().current('dashboard')}
                                    >
                                        Dashboard
                                    </NavLink>
                                </div>

                                <div className="hidden space-x-8 sm:-my-px sm:ml-10 sm:flex">
                                    <NavLink
                                        href={route('listings')}
                                        active={route().current('listings')}
                                    >
                                        USDT offers
                                    </NavLink>
                                </div>

                                <div className="hidden space-x-8 sm:-my-px sm:ml-10 sm:flex">
                                    <NavLink
                                        href={route('buy_orders.index')}
                                        active={route().current('buy_orders.index')}
                                    >
                                        MoMo offers
                                    </NavLink>
                                </div>

                                <div className="hidden space-x-8 sm:-my-px sm:ml-10 sm:flex">
                                    <NavLink
                                        href={route('pay')}
                                        active={route().current('pay')}
                                    >
                                        Pay with USDT
                                    </NavLink>
                                </div>

                                <div className="hidden space-x-8 sm:-my-px sm:ml-10 sm:flex">
                                    <Dropdown
                                        align="left"
                                        width="48"
                                        renderTrigger={() => {
                                            const active =
                                                route().current('assistant.show') ||
                                                route().current('agent.proposals.*');

                                            return (
                                                <button
                                                    type="button"
                                                    className={`inline-flex items-center gap-1 border-b-2 px-1 pt-1 text-sm font-medium leading-5 transition focus:outline-none ${
                                                        active
                                                            ? 'border-indigo-400 text-gray-900 focus:border-indigo-700'
                                                            : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700 focus:border-gray-300 focus:text-gray-700'
                                                    }`}
                                                >
                                                    Agent
                                                    <svg
                                                        className="h-4 w-4 shrink-0"
                                                        xmlns="http://www.w3.org/2000/svg"
                                                        viewBox="0 0 20 20"
                                                        fill="currentColor"
                                                        aria-hidden="true"
                                                    >
                                                        <path
                                                            fillRule="evenodd"
                                                            d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                                                            clipRule="evenodd"
                                                        />
                                                    </svg>
                                                </button>
                                            );
                                        }}
                                    >
                                        <DropdownLink href={route('assistant.show')}>
                                            Assistant
                                        </DropdownLink>
                                        <DropdownLink href={route('agent.proposals.index')}>
                                            Proposals
                                        </DropdownLink>
                                    </Dropdown>
                                </div>
                            </div>

                            {
                                user ?
                                    <div className="hidden sm:flex sm:items-center sm:ml-6">
                                        <div className="ml-3 relative">
                                            <>
                                                {window.ethereum ?
                                                    (
                                                        !user.eth_address &&
                                                        (
                                                            <MetamaskButton loginWithMetamask={loginWithMetamask} />
                                                        )
                                                    )
                                                    :
                                                    (
                                                        <MetamaskButton loginWithMetamask={loginWithMetamask} />
                                                    )
                                                }
                                            </>
                                        </div>

                                        <button
                                            type="button"
                                            className="ml-2 inline-flex items-center rounded-lg border border-ink/15 bg-white px-4 py-2.5 text-center text-sm font-semibold text-ink transition hover:border-emerald"
                                            onClick={() => setCreateMoMoOfferModalOpen(true)}
                                        >
                                            List MoMo
                                        </button>
                                        <button
                                            type="button"
                                            className="ml-2 inline-flex items-center rounded-lg bg-emerald px-5 py-2.5 text-center text-sm font-semibold text-white transition hover:bg-emerald-deep"
                                            onClick={() => setCreateTransactionModalOpen(true)}
                                        >
                                            List USDT
                                            <span className="pl-2"><BsCashCoin /></span>
                                        </button>
                                        <div className="ml-3 relative">
                                            {/* <!-- Teams Dropdown --> */}
                                            {page.props.jetstream.hasTeamFeatures ? (
                                                <Dropdown
                                                    align="right"
                                                    width="60"
                                                    renderTrigger={() => (
                                                        <span className="inline-flex rounded-md">
                                                            <button
                                                                type="button"
                                                                className="inline-flex items-center px-3 py-2 border border-transparent text-sm leading-4 font-medium rounded-md text-gray-500 bg-white hover:bg-gray-50 hover:text-gray-700 focus:outline-none focus:bg-gray-50 active:bg-gray-50 transition"
                                                            >
                                                                {user.current_team?.name}

                                                                <svg
                                                                    className="ml-2 -mr-0.5 h-4 w-4"
                                                                    xmlns="http://www.w3.org/2000/svg"
                                                                    viewBox="0 0 20 20"
                                                                    fill="currentColor"
                                                                >
                                                                    <path
                                                                        fillRule="evenodd"
                                                                        d="M10 3a1 1 0 01.707.293l3 3a1 1 0 01-1.414 1.414L10 5.414 7.707 7.707a1 1 0 01-1.414-1.414l3-3A1 1 0 0110 3zm-3.707 9.293a1 1 0 011.414 0L10 14.586l2.293-2.293a1 1 0 011.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z"
                                                                        clipRule="evenodd"
                                                                    />
                                                                </svg>
                                                            </button>
                                                        </span>
                                                    )}
                                                >
                                                    <div className="w-60">
                                                        {/* <!-- Team Management --> */}
                                                        {page.props.jetstream.hasTeamFeatures ? (
                                                            <>
                                                                <div className="block px-4 py-2 text-xs text-gray-400">
                                                                    Manage Team
                                                                </div>

                                                                {/* <!-- Team Settings --> */}
                                                                <DropdownLink
                                                                    href={route('teams.show', [
                                                                        user.current_team!,
                                                                    ])}
                                                                >
                                                                    Team Settings
                                                                </DropdownLink>

                                                                {page.props.jetstream.canCreateTeams ? (
                                                                    <DropdownLink href={route('teams.create')}>
                                                                        Create New Team
                                                                    </DropdownLink>
                                                                ) : null}

                                                                <div className="border-t border-gray-100"></div>

                                                                {/* <!-- Team Switcher --> */}
                                                                <div className="block px-4 py-2 text-xs text-gray-400">
                                                                    Switch Teams
                                                                </div>

                                                                {user.all_teams?.map(team => (
                                                                    <form
                                                                        onSubmit={e => switchToTeam(e, team)}
                                                                        key={team.id}
                                                                    >
                                                                        <DropdownLink as="button">
                                                                            <div className="flex items-center">
                                                                                {team.id ==
                                                                                    user.current_team_id && (
                                                                                        <svg
                                                                                            className="mr-2 h-5 w-5 text-green-400"
                                                                                            fill="none"
                                                                                            strokeLinecap="round"
                                                                                            strokeLinejoin="round"
                                                                                            strokeWidth="2"
                                                                                            stroke="currentColor"
                                                                                            viewBox="0 0 24 24"
                                                                                        >
                                                                                            <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                                                                        </svg>
                                                                                    )}
                                                                                <div>{team.name}</div>
                                                                            </div>
                                                                        </DropdownLink>
                                                                    </form>
                                                                ))}
                                                            </>
                                                        ) : null}
                                                    </div>
                                                </Dropdown>
                                            ) : null}
                                        </div>

                                        {/* <!-- Settings Dropdown --> */}
                                        <div className="ml-3 relative">
                                            <Dropdown
                                                align="right"
                                                width="48"
                                                renderTrigger={() => (
                                                    <button
                                                        type="button"
                                                        className="flex rounded-full border border-transparent p-0.5 transition hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald/30"
                                                        aria-label="Account menu"
                                                    >
                                                        <img
                                                            className="h-8 w-8 rounded-full object-cover"
                                                            src={user.profile_photo_url}
                                                            alt=""
                                                        />
                                                    </button>
                                                )}
                                            >
                                                {/* <!-- Account Management --> */}
                                                <div className="border-b border-gray-100 px-4 py-3">
                                                    <p className="truncate text-sm font-semibold text-gray-800">
                                                        {user.name}
                                                    </p>
                                                    {accountEns.name ? (
                                                        <p className="truncate text-xs text-emerald-deep">
                                                            {accountEns.name}
                                                        </p>
                                                    ) : null}
                                                    <p className="truncate text-xs text-gray-400">
                                                        {user.email}
                                                    </p>
                                                </div>

                                                <DropdownLink href={route('assistant.show')}>
                                                    Assistant
                                                </DropdownLink>

                                                <DropdownLink href={route('profile.show')}>
                                                    Profile
                                                </DropdownLink>

                                                {page.props.jetstream.hasApiFeatures ? (
                                                    <DropdownLink href={route('api-tokens.index')}>
                                                        API Tokens
                                                    </DropdownLink>
                                                ) : null}

                                                <div className="border-t border-gray-100"></div>

                                                {/* <!-- Authentication --> */}
                                                <form onSubmit={logout}>
                                                    <DropdownLink as="button">Log Out</DropdownLink>
                                                </form>
                                            </Dropdown>
                                        </div>
                                    </div>
                                    :
                                    <div className="hidden items-center gap-2 sm:flex">
                                        <MetamaskButton loginWithMetamask={loginWithMetamask} />
                                        <Link
                                            href={route('login')}
                                            className="rounded-lg bg-emerald px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-deep"
                                        >
                                            Log in
                                        </Link>
                                        <Link
                                            href={route('register')}
                                            className="rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-deep"
                                        >
                                            Register
                                        </Link>
                                    </div>
                            }

                            {/* <!-- Hamburger --> */}
                            <div className="-mr-2 flex items-center sm:hidden">
                                <button
                                    onClick={() =>
                                        setShowingNavigationDropdown(!showingNavigationDropdown)
                                    }
                                    className="inline-flex items-center justify-center p-2 rounded-md text-gray-400 hover:text-gray-500 hover:bg-gray-100 focus:outline-none focus:bg-gray-100 focus:text-gray-500 transition"
                                >
                                    <svg
                                        className="h-6 w-6"
                                        stroke="currentColor"
                                        fill="none"
                                        viewBox="0 0 24 24"
                                    >
                                        <path
                                            className={classNames({
                                                hidden: showingNavigationDropdown,
                                                'inline-flex': !showingNavigationDropdown,
                                            })}
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth="2"
                                            d="M4 6h16M4 12h16M4 18h16"
                                        />
                                        <path
                                            className={classNames({
                                                hidden: !showingNavigationDropdown,
                                                'inline-flex': showingNavigationDropdown,
                                            })}
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth="2"
                                            d="M6 18L18 6M6 6l12 12"
                                        />
                                    </svg>
                                </button>
                            </div>
                        </div>
                    </div>
                    {/* <!-- Responsive Navigation Menu --> */}
                    {
                        user &&
                        <div
                            className={classNames('sm:hidden', {
                                block: showingNavigationDropdown,
                                hidden: !showingNavigationDropdown,
                            })}
                        >
                            <div className="pt-2 pb-3 space-y-1">
                                <ResponsiveNavLink
                                    href={route('home')}
                                    active={route().current('home')}
                                >
                                    Home
                                </ResponsiveNavLink>
                                <ResponsiveNavLink
                                    href={route('dashboard')}
                                    active={route().current('dashboard')}
                                >
                                    Dashboard
                                </ResponsiveNavLink>
                                <ResponsiveNavLink
                                    href={route('listings')}
                                    active={route().current('listings')}
                                >
                                    USDT offers
                                </ResponsiveNavLink>
                                <ResponsiveNavLink
                                    href={route('buy_orders.index')}
                                    active={route().current('buy_orders.index')}
                                >
                                    MoMo offers
                                </ResponsiveNavLink>
                                <ResponsiveNavLink
                                    href={route('pay')}
                                    active={route().current('pay')}
                                >
                                    Pay with USDT
                                </ResponsiveNavLink>
                                <ResponsiveNavLink
                                    href={route('assistant.show')}
                                    active={route().current('assistant.show')}
                                >
                                    Assistant
                                </ResponsiveNavLink>
                                <div className="pl-4">
                                    <ResponsiveNavLink
                                        href={route('agent.proposals.index')}
                                        active={route().current('agent.proposals.*')}
                                    >
                                        Proposals
                                    </ResponsiveNavLink>
                                </div>
                                <div className="px-4 pt-2 space-y-2">
                                    <button
                                        type="button"
                                        className="w-full rounded-lg border border-ink/15 px-4 py-2.5 text-left text-sm font-semibold text-ink"
                                        onClick={() => {
                                            setShowingNavigationDropdown(false);
                                            setCreateMoMoOfferModalOpen(true);
                                        }}
                                    >
                                        List MoMo
                                    </button>
                                    <button
                                        type="button"
                                        className="w-full rounded-lg bg-emerald px-4 py-2.5 text-left text-sm font-semibold text-white"
                                        onClick={() => {
                                            setShowingNavigationDropdown(false);
                                            setCreateTransactionModalOpen(true);
                                        }}
                                    >
                                        List USDT
                                    </button>
                                </div>
                            </div>

                            {/* <!-- Responsive Settings Options --> */}
                            <div className="pt-4 pb-1 border-t border-gray-200">
                                <div className="flex items-center px-4">
                                    {page.props.jetstream.managesProfilePhotos ? (
                                        <div className="flex-shrink-0 mr-3">
                                            <img
                                                className="h-10 w-10 rounded-full object-cover"
                                                src={user.profile_photo_url}
                                                alt={user.name}
                                            />
                                        </div>
                                    ) : null}

                                    <div>
                                        <div className="font-medium text-base text-gray-800">
                                            {user.name}
                                        </div>
                                        {accountEns.name ? (
                                            <div className="text-sm text-emerald-deep">
                                                {accountEns.name}
                                            </div>
                                        ) : null}
                                        <div className="font-medium text-sm text-gray-500">
                                            {user.email}
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-3 space-y-1">
                                    <ResponsiveNavLink
                                        href={route('profile.show')}
                                        active={route().current('profile.show')}
                                    >
                                        Profile
                                    </ResponsiveNavLink>

                                    {page.props.jetstream.hasApiFeatures ? (
                                        <ResponsiveNavLink
                                            href={route('api-tokens.index')}
                                            active={route().current('api-tokens.index')}
                                        >
                                            API Tokens
                                        </ResponsiveNavLink>
                                    ) : null}

                                    {/* <!-- Authentication --> */}
                                    <form method="POST" onSubmit={logout}>
                                        <ResponsiveNavLink as="button">
                                            Log Out
                                        </ResponsiveNavLink>
                                    </form>

                                    {/* <!-- Team Management --> */}
                                    {page.props.jetstream.hasTeamFeatures ? (
                                        <>
                                            <div className="border-t border-gray-200"></div>

                                            <div className="block px-4 py-2 text-xs text-gray-400">
                                                Manage Team
                                            </div>

                                            {/* <!-- Team Settings --> */}
                                            <ResponsiveNavLink
                                                href={route('teams.show', [
                                                    user.current_team!,
                                                ])}
                                                active={route().current('teams.show')}
                                            >
                                                Team Settings
                                            </ResponsiveNavLink>

                                            {page.props.jetstream.canCreateTeams ? (
                                                <ResponsiveNavLink
                                                    href={route('teams.create')}
                                                    active={route().current('teams.create')}
                                                >
                                                    Create New Team
                                                </ResponsiveNavLink>
                                            ) : null}

                                            <div className="border-t border-gray-200"></div>

                                            {/* <!-- Team Switcher --> */}
                                            <div className="block px-4 py-2 text-xs text-gray-400">
                                                Switch Teams
                                            </div>
                                            {user?.all_teams?.map(team => (
                                                <form onSubmit={e => switchToTeam(e, team)} key={team.id}>
                                                    <ResponsiveNavLink as="button">
                                                        <div className="flex items-center">
                                                            {team.id == user.current_team_id && (
                                                                <svg
                                                                    className="mr-2 h-5 w-5 text-green-400"
                                                                    fill="none"
                                                                    strokeLinecap="round"
                                                                    strokeLinejoin="round"
                                                                    strokeWidth="2"
                                                                    stroke="currentColor"
                                                                    viewBox="0 0 24 24"
                                                                >
                                                                    <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path>
                                                                </svg>
                                                            )}
                                                            <div>{team.name}</div>
                                                        </div>
                                                    </ResponsiveNavLink>
                                                </form>
                                            ))}
                                        </>
                                    ) : null}
                                </div>
                            </div>
                        </div>
                    }
                </nav>

                {/* <!-- Page Heading --> */}
                {renderHeader ? (
                    <header className="bg-white shadow">
                        <div className="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
                            {renderHeader()}
                        </div>
                    </header>
                ) : null}

                {/* <!-- Page Content --> */}
                <main className="flex-1">{children({ modal, setModal, walletAddress, setWalletAddress, createTransactionModalOpen, setCreateTransactionModalOpen, user, window })}</main>
            </div>

            <footer className="border-t border-[var(--line)] bg-white/80 px-4 py-8 md:px-6">
                <span className="block text-sm text-ink-muted sm:text-center">
                    © {new Date().getFullYear()}{' '}
                    <a href="https://p2p.oneziko.com/" className="font-medium text-ink hover:underline">
                        e-Mpiya P2P MoMo Crypto eXchange
                    </a>
                    . All rights reserved.
                </span>
            </footer>

            <GenericModal dialogOpen={dialogOpen} setDialogOpen={setDialogOpen} dialogTitle={dialogTitle} dialogMessage={dialogMessage} />
            <CreateTransactionModal modalOpen={createTransactionModalOpen} setModalOpen={setCreateTransactionModalOpen} />
            <CreateMoMoOfferModal modalOpen={createMoMoOfferModalOpen} setModalOpen={setCreateMoMoOfferModalOpen} />
            <AssistantDock />
        </div>
    );
}
