import { $, component$, useSignal } from "@qwik.dev/core";
import { Form, Link, useLocation } from "@qwik.dev/router";
import { t } from "~/contracts/i18n";
import type { LogoutAction, MainMenuItems, NavUser } from "~/contracts/layout";
import { NavSearch } from "~theme/chrome/NavSearch/NavSearch";

const Chevron = ({ open }: { open: boolean }) => (
	<svg
		aria-hidden="true"
		class={`h-4 w-4 text-text-muted transition-transform ${open ? "rotate-180" : ""}`}
		fill="none"
		stroke="currentColor"
		viewBox="0 0 24 24"
	>
		<path
			stroke-linecap="round"
			stroke-linejoin="round"
			stroke-width="2"
			d="M19 9l-7 7-7-7"
		/>
	</svg>
);

/**
 * Themed site navigation. Receives the user/menu/logout-action data as props
 * from `src/routes/layout.tsx` instead of calling its loaders directly, so the
 * theme stays decoupled from core loader identities.
 */
export const Navigation = component$<{
	user: NavUser;
	menuItems: MainMenuItems;
	logoutAction: LogoutAction;
}>(({ user, menuItems, logoutAction }) => {
	useLocation();
	const showUserMenu = useSignal(false);
	const showMobileMenu = useSignal(false);
	// ID of the open mobile submenu ("user" or a nav item id), null = all collapsed
	const openMobileSubmenu = useSignal<string | null>(null);

	const menu = Array.isArray(menuItems) ? menuItems : [];

	const toggleUserMenu = $(() => {
		showUserMenu.value = !showUserMenu.value;
	});

	const toggleMobileMenu = $(() => {
		showMobileMenu.value = !showMobileMenu.value;
	});

	const toggleMobileSubmenu = $((id: string) => {
		openMobileSubmenu.value = openMobileSubmenu.value === id ? null : id;
	});

	return (
		<nav class="bg-white shadow-md relative">
			<div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
				<div class="flex justify-between h-16">
					<div class="flex">
						<Link
							href="/"
							class="flex items-center gap-2 px-3 text-xl font-bold text-primary hover:text-primary"
						>
							<img
								src="/static/logo.svg"
								alt=""
								width="32"
								height="32"
								class="shrink-0"
							/>
							{t("theme.navigation.communityHub")}
						</Link>
					</div>

					<div class="flex items-center space-x-4">
						{/* Desktop nav items */}
						{menu.length > 0 && (
							<div class="hidden md:flex items-center space-x-2">
								{menu.map((item) =>
									item.children && item.children.length > 0 ? (
										<div key={item.id} class="relative group">
											<a
												href={item.url || "#"}
												class="px-3 py-2 text-text-secondary hover:text-primary font-medium transition-colors"
											>
												{item.title}
											</a>
											<div class="absolute left-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50 hidden group-hover:block">
												{item.children.map((child) => (
													<a
														key={child.id}
														href={child.url}
														class="block px-4 py-2 text-text-secondary hover:bg-bg-muted"
													>
														{child.title}
													</a>
												))}
											</div>
										</div>
									) : (
										<a
											key={item.id}
											href={item.url}
											class="px-3 py-2 text-text-secondary hover:text-primary font-medium transition-colors"
										>
											{item.title}
										</a>
									),
								)}
							</div>
						)}

						{/* Search: a box with suggestions on wide screens, a link on small ones */}
						<div class="hidden md:block">
							<NavSearch />
						</div>
						<Link
							href="/search"
							aria-label={t("theme.navigation.search")}
							title={t("theme.navigation.search")}
							data-testid="nav-search"
							class="flex md:hidden items-center justify-center w-10 h-10 rounded-md text-text-secondary hover:text-primary hover:bg-bg-muted transition-colors"
						>
							<svg
								aria-hidden="true"
								class="h-5 w-5"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								viewBox="0 0 24 24"
							>
								<circle cx="11" cy="11" r="7" />
								<path stroke-linecap="round" d="m20 20-3.5-3.5" />
							</svg>
						</Link>

						{/* Desktop user menu */}
						<div class="hidden md:block">
							{user ? (
								<div class="relative">
									<button
										type="button"
										onClick$={toggleUserMenu}
										aria-label={t("theme.navigation.profileMenu")}
										data-testid="profile-menu"
										aria-haspopup="menu"
										aria-expanded={showUserMenu.value}
										class="flex items-center gap-2 px-3 py-2 text-text-secondary hover:text-primary font-medium transition-colors"
									>
										{user.profilePictureSmallUrl ? (
											<img
												src={user.profilePictureSmallUrl}
												alt=""
												width={28}
												height={28}
												class="w-7 h-7 rounded-full object-cover border border-border"
											/>
										) : (
											<span class="w-7 h-7 rounded-full bg-border flex items-center justify-center text-text-muted text-xs font-semibold">
												{user.displayName.charAt(0).toUpperCase()}
											</span>
										)}
										{user.displayName}
										{user.waiting > 0 && (
											<span
												class="ml-1 rounded-full bg-primary px-1.5 text-xs font-semibold text-white"
												data-testid="profile-menu-waiting"
												title={t("theme.navigation.waitingForYou", {
													count: user.waiting,
												})}
											>
												{user.waiting}
											</span>
										)}
										<svg
											aria-hidden="true"
											class="ml-2 h-4 w-4"
											fill="none"
											stroke="currentColor"
											viewBox="0 0 24 24"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												d="M19 9l-7 7-7-7"
											/>
										</svg>
									</button>

									{showUserMenu.value && (
										<div class="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50">
											<Link
												href="/profile"
												class="flex items-center justify-between px-4 py-2 text-text-secondary hover:bg-bg-muted"
											>
												{t("theme.navigation.myProfile")}
												{user.waiting > 0 && (
													<span class="rounded-full bg-primary px-1.5 text-xs font-semibold text-white">
														{user.waiting}
													</span>
												)}
											</Link>
											<Link
												href="/profile/settings"
												class="block px-4 py-2 text-text-secondary hover:bg-bg-muted"
											>
												{t("theme.navigation.settings")}
											</Link>
											{user.links.map((link) => (
												<Link
													key={link.url}
													href={link.url}
													class="block px-4 py-2 text-text-secondary hover:bg-bg-muted"
												>
													{link.label}
												</Link>
											))}
											{user.isAdmin && (
												<Link
													href="/admin"
													class="block px-4 py-2 text-text-secondary hover:bg-bg-muted"
												>
													{t("theme.navigation.adminArea")}
												</Link>
											)}
											<Form action={logoutAction}>
												<button
													type="submit"
													aria-label={t("theme.navigation.logout")}
													class="block w-full text-left px-4 py-2 text-text-secondary hover:bg-bg-muted"
												>
													{t("theme.navigation.logout")}
												</button>
											</Form>
										</div>
									)}
								</div>
							) : (
								<Link
									href="/login"
									class="flex items-center px-4 py-2 bg-primary text-white rounded-sm hover:bg-primary-dark font-medium transition-colors"
								>
									{t("theme.navigation.login")}
								</Link>
							)}
						</div>

						{/* Mobile hamburger button */}
						<button
							type="button"
							onClick$={toggleMobileMenu}
							aria-label={t("theme.navigation.toggleMobileMenu")}
							aria-expanded={showMobileMenu.value}
							class="md:hidden flex items-center justify-center w-10 h-10 rounded-md text-text-secondary hover:text-primary hover:bg-bg-muted transition-colors"
						>
							{showMobileMenu.value ? (
								<svg
									aria-hidden="true"
									class="h-6 w-6"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M6 18L18 6M6 6l12 12"
									/>
								</svg>
							) : (
								<svg
									aria-hidden="true"
									class="h-6 w-6"
									fill="none"
									stroke="currentColor"
									viewBox="0 0 24 24"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										stroke-width="2"
										d="M4 6h16M4 12h16M4 18h16"
									/>
								</svg>
							)}
						</button>
					</div>
				</div>
			</div>

			{/* Mobile menu panel */}
			{showMobileMenu.value && (
				<div class="md:hidden absolute top-full left-0 right-0 bg-white shadow-lg z-40 border-t border-border">
					{/* User section */}
					{user ? (
						<div class="border-b border-border">
							<button
								type="button"
								onClick$={() => toggleMobileSubmenu("user")}
								class="flex items-center justify-between w-full gap-3 px-4 py-3 bg-bg hover:bg-bg-muted transition-colors"
								aria-expanded={openMobileSubmenu.value === "user"}
							>
								<div class="flex items-center gap-3">
									{user.profilePictureSmallUrl ? (
										<img
											src={user.profilePictureSmallUrl}
											alt=""
											width={36}
											height={36}
											class="w-9 h-9 rounded-full object-cover border border-border"
										/>
									) : (
										<span class="w-9 h-9 rounded-full bg-border flex items-center justify-center text-text-muted text-sm font-semibold">
											{user.displayName.charAt(0).toUpperCase()}
										</span>
									)}
									<span class="font-medium text-text">{user.displayName}</span>
									{user.waiting > 0 && (
										<span
											class="rounded-full bg-primary px-1.5 text-xs font-semibold text-white"
											title={t("theme.navigation.waitingForYou", {
												count: user.waiting,
											})}
										>
											{user.waiting}
										</span>
									)}
								</div>
								<Chevron open={openMobileSubmenu.value === "user"} />
							</button>
							{openMobileSubmenu.value === "user" && (
								<>
									<a
										href="/profile"
										class="block px-4 py-3 text-text-secondary hover:bg-bg-muted"
									>
										{t("theme.navigation.myProfile")}
									</a>
									<a
										href="/profile/settings"
										class="block px-4 py-3 text-text-secondary hover:bg-bg-muted"
									>
										{t("theme.navigation.settings")}
									</a>
									{user.links.map((link) => (
										<a
											key={link.url}
											href={link.url}
											class="block px-4 py-3 text-text-secondary hover:bg-bg-muted"
										>
											{link.label}
										</a>
									))}
									{user.isAdmin && (
										<a
											href="/admin"
											class="block px-4 py-3 text-text-secondary hover:bg-bg-muted"
										>
											{t("theme.navigation.adminArea")}
										</a>
									)}
									<Form action={logoutAction}>
										<button
											type="submit"
											aria-label={t("theme.navigation.logout")}
											class="block w-full text-left px-4 py-3 text-text-secondary hover:bg-bg-muted"
										>
											{t("theme.navigation.logout")}
										</button>
									</Form>
								</>
							)}
						</div>
					) : (
						<div class="border-b border-border px-4 py-3">
							<a
								href="/login"
								class="flex items-center justify-center w-full px-4 py-2 bg-primary text-white rounded-sm hover:bg-primary-dark font-medium transition-colors"
							>
								{t("theme.navigation.login")}
							</a>
						</div>
					)}

					{/* Nav items */}
					{menu.length > 0 && (
						<div>
							{menu.map((item) =>
								item.children && item.children.length > 0 ? (
									<div key={item.id}>
										<button
											type="button"
											onClick$={() => toggleMobileSubmenu(item.id)}
											class="flex items-center justify-between w-full px-4 py-3 text-text-secondary hover:bg-bg-muted font-medium"
											aria-expanded={openMobileSubmenu.value === item.id}
										>
											{item.title}
											<Chevron open={openMobileSubmenu.value === item.id} />
										</button>
										{openMobileSubmenu.value === item.id &&
											item.children.map((child) => (
												<a
													key={child.id}
													href={child.url}
													class="block pl-8 pr-4 py-2.5 text-text-secondary hover:bg-bg-muted text-sm"
												>
													{child.title}
												</a>
											))}
									</div>
								) : (
									<a
										key={item.id}
										href={item.url}
										class="block px-4 py-3 text-text-secondary hover:bg-bg-muted font-medium"
									>
										{item.title}
									</a>
								),
							)}
						</div>
					)}
				</div>
			)}
		</nav>
	);
});
