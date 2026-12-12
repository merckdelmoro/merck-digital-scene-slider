// Scene Slider › Sliders: the slider list and the full-screen visual editor, one app on
// WordPress' own React (wp.element). The page's URL says which screen shows:
//   admin.php?page=mdscene              the list
//   admin.php?page=mdscene&new=1        the list, with "New slider" open
//   admin.php?page=mdscene&slider=12    the editor
import { createRoot, useEffect, useState } from '@wordpress/element';
import { SliderList } from './list/SliderList';
import { Editor } from './editor/Editor';
import { Overlays } from './ui';
import './admin.css';

type Route = { screen: 'list'; create: boolean } | { screen: 'editor'; id: number };

function readRoute(): Route {
	const params = new URLSearchParams(window.location.search);
	const id = Number(params.get('slider'));
	if (Number.isInteger(id) && id > 0) return { screen: 'editor', id };
	return { screen: 'list', create: params.get('new') === '1' };
}

/** Moves between the screens without reloading the page (the back button works too). */
export function navigate(to: { slider?: number; create?: boolean }) {
	const url = new URL(window.location.href);
	url.searchParams.delete('slider');
	url.searchParams.delete('new');
	if (to.slider) url.searchParams.set('slider', String(to.slider));
	if (to.create) url.searchParams.set('new', '1');
	window.history.pushState({}, '', url);
	window.dispatchEvent(new Event('mdscene:navigate'));
}

function App() {
	const [route, setRoute] = useState<Route>(readRoute);
	useEffect(() => {
		const update = () => setRoute(readRoute());
		window.addEventListener('popstate', update);
		window.addEventListener('mdscene:navigate', update);
		return () => { window.removeEventListener('popstate', update); window.removeEventListener('mdscene:navigate', update); };
	}, []);
	useEffect(() => {
		document.body.classList.toggle('mdsc-editing-screen', route.screen === 'editor');
		window.scrollTo(0, 0);
	}, [route]);
	return <>
		{route.screen === 'editor'
			? <Editor key={route.id} sliderId={route.id} onExit={() => navigate({})} />
			: <SliderList initialCreate={route.create} onOpen={(id) => navigate({ slider: id })} />}
		<Overlays />
	</>;
}

const root = document.getElementById('mdscene-app');
if (root) createRoot(root).render(<App />);
