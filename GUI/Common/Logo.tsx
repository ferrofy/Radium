import { useId } from 'react';

export interface LogoProps {
  size?: number;
  className?: string;
  showWordmark?: boolean;
  animated?: boolean;
}

const OUTER_TILE_PATH = 'M492.0 256.0L491.9 310.2L491.7 330.2L491.3 345.2L490.7 357.6L489.9 368.3L489.0 377.8L487.9 386.5L486.7 394.4L485.3 401.7L483.7 408.5L481.9 414.9L479.9 420.8L477.8 426.4L475.5 431.7L473.0 436.7L470.3 441.4L467.4 445.8L464.4 450.0L461.1 453.9L457.6 457.6L453.9 461.1L450.0 464.4L445.8 467.4L441.4 470.3L436.7 473.0L431.7 475.5L426.4 477.8L420.8 479.9L414.9 481.9L408.5 483.7L401.7 485.3L394.4 486.7L386.5 487.9L377.8 489.0L368.3 489.9L357.6 490.7L345.2 491.3L330.2 491.7L310.2 491.9L256.0 492.0L201.8 491.9L181.8 491.7L166.8 491.3L154.4 490.7L143.7 489.9L134.2 489.0L125.5 487.9L117.6 486.7L110.3 485.3L103.5 483.7L97.1 481.9L91.2 479.9L85.6 477.8L80.3 475.5L75.3 473.0L70.6 470.3L66.2 467.4L62.0 464.4L58.1 461.1L54.4 457.6L50.9 453.9L47.6 450.0L44.6 445.8L41.7 441.4L39.0 436.7L36.5 431.7L34.2 426.4L32.1 420.8L30.1 414.9L28.3 408.5L26.7 401.7L25.3 394.4L24.1 386.5L23.0 377.8L22.1 368.3L21.3 357.6L20.7 345.2L20.3 330.2L20.1 310.2L20.0 256.0L20.1 201.8L20.3 181.8L20.7 166.8L21.3 154.4L22.1 143.7L23.0 134.2L24.1 125.5L25.3 117.6L26.7 110.3L28.3 103.5L30.1 97.1L32.1 91.2L34.2 85.6L36.5 80.3L39.0 75.3L41.7 70.6L44.6 66.2L47.6 62.0L50.9 58.1L54.4 54.4L58.1 50.9L62.0 47.6L66.2 44.6L70.6 41.7L75.3 39.0L80.3 36.5L85.6 34.2L91.2 32.1L97.1 30.1L103.5 28.3L110.3 26.7L117.6 25.3L125.5 24.1L134.2 23.0L143.7 22.1L154.4 21.3L166.8 20.7L181.8 20.3L201.8 20.1L256.0 20.0L310.2 20.1L330.2 20.3L345.2 20.7L357.6 21.3L368.3 22.1L377.8 23.0L386.5 24.1L394.4 25.3L401.7 26.7L408.5 28.3L414.9 30.1L420.8 32.1L426.4 34.2L431.7 36.5L436.7 39.0L441.4 41.7L445.8 44.6L450.0 47.6L453.9 50.9L457.6 54.4L461.1 58.1L464.4 62.0L467.4 66.2L470.3 70.6L473.0 75.3L475.5 80.3L477.8 85.6L479.9 91.2L481.9 97.1L483.7 103.5L485.3 110.3L486.7 117.6L487.9 125.5L489.0 134.2L489.9 143.7L490.7 154.4L491.3 166.8L491.7 181.8L491.9 201.8Z';
const RIM_TILE_PATH = 'M490.5 256.0L490.4 309.8L490.2 329.7L489.8 344.6L489.2 356.9L488.4 367.6L487.5 377.0L486.5 385.6L485.2 393.5L483.8 400.8L482.2 407.5L480.5 413.9L478.5 419.8L476.4 425.3L474.1 430.6L471.6 435.5L469.0 440.2L466.1 444.6L463.0 448.7L459.8 452.6L456.3 456.3L452.6 459.8L448.7 463.0L444.6 466.1L440.2 469.0L435.5 471.6L430.6 474.1L425.3 476.4L419.8 478.5L413.9 480.5L407.5 482.2L400.8 483.8L393.5 485.2L385.6 486.5L377.0 487.5L367.6 488.4L356.9 489.2L344.6 489.8L329.7 490.2L309.8 490.4L256.0 490.5L202.2 490.4L182.3 490.2L167.4 489.8L155.1 489.2L144.4 488.4L135.0 487.5L126.4 486.5L118.5 485.2L111.2 483.8L104.5 482.2L98.1 480.5L92.2 478.5L86.7 476.4L81.4 474.1L76.5 471.6L71.8 469.0L67.4 466.1L63.3 463.0L59.4 459.8L55.7 456.3L52.2 452.6L49.0 448.7L45.9 444.6L43.0 440.2L40.4 435.5L37.9 430.6L35.6 425.3L33.5 419.8L31.5 413.9L29.8 407.5L28.2 400.8L26.8 393.5L25.5 385.6L24.5 377.0L23.6 367.6L22.8 356.9L22.2 344.6L21.8 329.7L21.6 309.8L21.5 256.0L21.6 202.2L21.8 182.3L22.2 167.4L22.8 155.1L23.6 144.4L24.5 135.0L25.5 126.4L26.8 118.5L28.2 111.2L29.8 104.5L31.5 98.1L33.5 92.2L35.6 86.7L37.9 81.4L40.4 76.5L43.0 71.8L45.9 67.4L49.0 63.3L52.2 59.4L55.7 55.7L59.4 52.2L63.3 49.0L67.4 45.9L71.8 43.0L76.5 40.4L81.4 37.9L86.7 35.6L92.2 33.5L98.1 31.5L104.5 29.8L111.2 28.2L118.5 26.8L126.4 25.5L135.0 24.5L144.4 23.6L155.1 22.8L167.4 22.2L182.3 21.8L202.2 21.6L256.0 21.5L309.8 21.6L329.7 21.8L344.6 22.2L356.9 22.8L367.6 23.6L377.0 24.5L385.6 25.5L393.5 26.8L400.8 28.2L407.5 29.8L413.9 31.5L419.8 33.5L425.3 35.6L430.6 37.9L435.5 40.4L440.2 43.0L444.6 45.9L448.7 49.0L452.6 52.2L456.3 55.7L459.8 59.4L463.0 63.3L466.1 67.4L469.0 71.8L471.6 76.5L474.1 81.4L476.4 86.7L478.5 92.2L480.5 98.1L482.2 104.5L483.8 111.2L485.2 118.5L486.5 126.4L487.5 135.0L488.4 144.4L489.2 155.1L489.8 167.4L490.2 182.3L490.4 202.2Z';
const PLAY_PATH = 'M190.0 168.0Q190.0 140.0 214.2 154.1L343.8 229.9Q368.0 244.0 343.8 258.1L214.2 333.9Q190.0 348.0 190.0 320.0Z';
const FRONT_RIBBON_PATH = 'M191.5 -0.8L192.2 2.2L192.4 5.2L192.3 8.2L191.8 11.3L191.1 14.4L190.2 17.5L188.9 20.5L187.5 23.5L185.7 26.5L183.8 29.4L181.7 32.2L179.3 35.0L176.7 37.8L174.0 40.4L171.0 43.1L167.9 45.6L164.6 48.1L161.1 50.5L157.4 52.9L153.6 55.2L149.6 57.4L145.5 59.6L141.2 61.7L136.8 63.7L132.2 65.7L127.5 67.5L122.6 69.4L117.6 71.1L112.5 72.7L107.3 74.3L102.0 75.8L96.5 77.2L91.0 78.6L85.4 79.8L79.6 81.0L73.8 82.1L68.0 83.1L62.0 84.1L56.0 84.9L49.9 85.6L43.8 86.3L37.6 86.9L31.4 87.4L25.2 87.8L18.9 88.1L12.6 88.3L6.3 88.5L0.0 88.5L-6.3 88.5L-12.6 88.3L-18.9 88.1L-25.2 87.8L-31.4 87.4L-37.6 86.9L-43.8 86.3L-49.9 85.6L-56.0 84.9L-62.0 84.1L-68.0 83.1L-73.8 82.1L-79.6 81.0L-85.4 79.8L-91.0 78.6L-96.5 77.2L-102.0 75.8L-107.3 74.3L-112.5 72.7L-117.6 71.1L-122.6 69.4L-127.5 67.5L-132.2 65.7L-136.8 63.7L-141.2 61.7L-145.5 59.6L-149.6 57.4L-153.6 55.2L-157.4 52.9L-161.1 50.5L-164.6 48.1L-167.9 45.6L-171.0 43.1L-174.0 40.4L-176.7 37.8L-179.3 35.0L-181.7 32.2L-183.8 29.4L-185.7 26.5L-187.5 23.5L-188.9 20.5L-190.2 17.5L-191.1 14.4L-191.8 11.3L-192.3 8.2L-192.4 5.2L-192.2 2.2L-191.5 -0.8L-180.5 -0.5L-179.7 1.4L-179.0 3.3L-178.2 5.1L-177.4 6.8L-176.4 8.6L-175.2 10.3L-174.0 12.0L-172.6 13.8L-171.0 15.5L-169.3 17.2L-167.4 19.0L-165.3 20.7L-163.1 22.5L-160.7 24.2L-158.1 25.9L-155.3 27.6L-152.4 29.3L-149.3 31.0L-146.1 32.7L-142.7 34.3L-139.1 35.9L-135.4 37.5L-131.5 39.0L-127.4 40.5L-123.3 41.9L-118.9 43.3L-114.5 44.7L-109.9 46.0L-105.2 47.3L-100.4 48.5L-95.4 49.6L-90.4 50.7L-85.3 51.7L-80.0 52.7L-74.7 53.6L-69.3 54.5L-63.8 55.3L-58.2 56.0L-52.6 56.7L-46.9 57.3L-41.1 57.8L-35.3 58.2L-29.5 58.6L-23.7 58.9L-17.8 59.2L-11.9 59.4L-5.9 59.5L0.0 59.5L5.9 59.5L11.9 59.4L17.8 59.2L23.7 58.9L29.5 58.6L35.3 58.2L41.1 57.8L46.9 57.3L52.6 56.7L58.2 56.0L63.8 55.3L69.3 54.5L74.7 53.6L80.0 52.7L85.3 51.7L90.4 50.7L95.4 49.6L100.4 48.5L105.2 47.3L109.9 46.0L114.5 44.7L118.9 43.3L123.3 41.9L127.4 40.5L131.5 39.0L135.4 37.5L139.1 35.9L142.7 34.3L146.1 32.7L149.3 31.0L152.4 29.3L155.3 27.6L158.1 25.9L160.7 24.2L163.1 22.5L165.3 20.7L167.4 19.0L169.3 17.2L171.0 15.5L172.6 13.8L174.0 12.0L175.2 10.3L176.4 8.6L177.4 6.8L178.2 5.1L179.0 3.3L179.7 1.4L180.5 -0.5Z';
const FRONT_MASK_PATH = 'M204.3 -4.2L205.3 -0.2L205.6 4.0L205.5 8.1L205.1 12.3L204.2 16.4L203.1 20.5L201.6 24.4L199.8 28.3L197.8 32.0L195.5 35.6L192.9 39.1L190.2 42.5L187.3 45.8L184.1 48.9L180.8 51.9L177.3 54.9L173.6 57.7L169.8 60.5L165.8 63.1L161.6 65.7L157.3 68.1L152.9 70.5L148.3 72.8L143.5 75.0L138.6 77.1L133.6 79.1L128.5 81.1L123.2 83.0L117.8 84.7L112.3 86.4L106.7 88.0L101.0 89.6L95.2 91.0L89.3 92.3L83.3 93.6L77.2 94.7L71.0 95.8L64.8 96.8L58.5 97.7L52.1 98.5L45.7 99.2L39.3 99.8L32.8 100.3L26.3 100.7L19.7 101.1L13.2 101.3L6.6 101.5L0.0 101.5L-6.6 101.5L-13.2 101.3L-19.7 101.1L-26.3 100.7L-32.8 100.3L-39.3 99.8L-45.7 99.2L-52.1 98.5L-58.5 97.7L-64.8 96.8L-71.0 95.8L-77.2 94.7L-83.3 93.6L-89.3 92.3L-95.2 91.0L-101.0 89.6L-106.7 88.0L-112.3 86.4L-117.8 84.7L-123.2 83.0L-128.5 81.1L-133.6 79.1L-138.6 77.1L-143.5 75.0L-148.3 72.8L-152.9 70.5L-157.3 68.1L-161.6 65.7L-165.8 63.1L-169.8 60.5L-173.6 57.7L-177.3 54.9L-180.8 51.9L-184.1 48.9L-187.3 45.8L-190.2 42.5L-192.9 39.1L-195.5 35.6L-197.8 32.0L-199.8 28.3L-201.6 24.4L-203.1 20.5L-204.2 16.4L-205.1 12.3L-205.5 8.1L-205.6 4.0L-205.3 -0.2L-204.3 -4.2L-167.5 -1.0L-166.7 -0.0L-166.2 0.8L-165.7 1.6L-165.1 2.3L-164.5 3.1L-163.8 4.0L-163.1 4.9L-162.2 5.9L-161.1 6.9L-160.0 8.1L-158.6 9.3L-157.1 10.5L-155.4 11.9L-153.5 13.3L-151.4 14.7L-149.1 16.1L-146.6 17.6L-143.9 19.1L-141.1 20.6L-138.0 22.0L-134.8 23.5L-131.4 25.0L-127.8 26.4L-124.1 27.8L-120.2 29.2L-116.1 30.5L-111.9 31.9L-107.5 33.1L-103.0 34.4L-98.4 35.5L-93.6 36.7L-88.8 37.7L-83.8 38.8L-78.7 39.7L-73.5 40.6L-68.2 41.5L-62.8 42.3L-57.3 43.0L-51.8 43.7L-46.2 44.2L-40.6 44.8L-34.9 45.2L-29.1 45.6L-23.3 45.9L-17.5 46.2L-11.7 46.4L-5.9 46.5L0.0 46.5L5.9 46.5L11.7 46.4L17.5 46.2L23.3 45.9L29.1 45.6L34.9 45.2L40.6 44.8L46.2 44.2L51.8 43.7L57.3 43.0L62.8 42.3L68.2 41.5L73.5 40.6L78.7 39.7L83.8 38.8L88.8 37.7L93.6 36.7L98.4 35.5L103.0 34.4L107.5 33.1L111.9 31.9L116.1 30.5L120.2 29.2L124.1 27.8L127.8 26.4L131.4 25.0L134.8 23.5L138.0 22.0L141.1 20.6L143.9 19.1L146.6 17.6L149.1 16.1L151.4 14.7L153.5 13.3L155.4 11.9L157.1 10.5L158.6 9.3L160.0 8.1L161.1 6.9L162.2 5.9L163.1 4.9L163.8 4.0L164.5 3.1L165.1 2.3L165.7 1.6L166.2 0.8L166.7 -0.0L167.5 -1.0Z';
const BACK_RIBBON_PATH = 'M-191.5 0.0L-191.3 -3.3L-190.8 -6.5L-189.9 -9.7L-188.8 -12.9L-187.5 -16.0L-185.8 -19.0L-183.9 -22.0L-181.7 -24.9L-179.3 -27.7L-176.6 -30.5L-173.8 -33.2L-170.6 -35.8L-167.3 -38.4L-163.7 -40.9L-160.0 -43.3L-156.0 -45.7L-151.8 -47.9L-147.4 -50.2L-142.9 -52.3L-138.1 -54.4L-133.1 -56.4L-128.0 -58.3L-122.7 -60.1L-117.3 -61.9L-111.6 -63.6L-105.9 -65.2L-100.0 -66.7L-93.9 -68.1L-87.8 -69.4L-81.5 -70.7L-75.1 -71.8L-68.6 -72.8L-62.0 -73.8L-55.3 -74.7L-48.6 -75.4L-41.7 -76.1L-34.9 -76.6L-28.0 -77.1L-21.0 -77.4L-14.0 -77.7L-7.0 -77.8L-0.0 -77.9L7.0 -77.8L14.0 -77.7L21.0 -77.4L28.0 -77.1L34.9 -76.6L41.7 -76.1L48.6 -75.4L55.3 -74.7L62.0 -73.8L68.6 -72.8L75.1 -71.8L81.5 -70.7L87.8 -69.4L93.9 -68.1L100.0 -66.7L105.9 -65.2L111.6 -63.6L117.3 -61.9L122.7 -60.1L128.0 -58.3L133.1 -56.4L138.1 -54.4L142.9 -52.3L147.4 -50.2L151.8 -47.9L156.0 -45.7L160.0 -43.3L163.7 -40.9L167.3 -38.4L170.6 -35.8L173.8 -33.2L176.6 -30.5L179.3 -27.7L181.7 -24.9L183.9 -22.0L185.8 -19.0L187.5 -16.0L188.8 -12.9L189.9 -9.7L190.8 -6.5L191.3 -3.3L191.5 -0.0L180.5 -0.0L180.5 -2.3L180.2 -4.5L179.7 -6.8L179.0 -9.2L178.1 -11.5L176.9 -13.9L175.4 -16.3L173.8 -18.7L171.8 -21.2L169.6 -23.6L167.2 -26.0L164.5 -28.4L161.6 -30.8L158.4 -33.1L155.0 -35.4L151.4 -37.7L147.5 -39.9L143.4 -42.1L139.1 -44.2L134.6 -46.3L129.9 -48.3L125.0 -50.2L119.9 -52.0L114.7 -53.8L109.3 -55.5L103.7 -57.1L98.0 -58.6L92.1 -60.1L86.1 -61.4L79.9 -62.7L73.7 -63.9L67.3 -64.9L60.9 -65.9L54.3 -66.8L47.7 -67.5L41.0 -68.2L34.3 -68.8L27.5 -69.3L20.7 -69.6L13.8 -69.9L6.9 -70.0L-0.0 -70.1L-6.9 -70.0L-13.8 -69.9L-20.7 -69.6L-27.5 -69.3L-34.3 -68.8L-41.0 -68.2L-47.7 -67.5L-54.3 -66.8L-60.9 -65.9L-67.3 -64.9L-73.7 -63.9L-79.9 -62.7L-86.1 -61.4L-92.1 -60.1L-98.0 -58.6L-103.7 -57.1L-109.3 -55.5L-114.7 -53.8L-119.9 -52.0L-125.0 -50.2L-129.9 -48.3L-134.6 -46.3L-139.1 -44.2L-143.4 -42.1L-147.5 -39.9L-151.4 -37.7L-155.0 -35.4L-158.4 -33.1L-161.6 -30.8L-164.5 -28.4L-167.2 -26.0L-169.6 -23.6L-171.8 -21.2L-173.8 -18.7L-175.4 -16.3L-176.9 -13.9L-178.1 -11.5L-179.0 -9.2L-179.7 -6.8L-180.2 -4.5L-180.5 -2.3L-180.5 0.0Z';
const NODE_X = 138.2;
const NODE_Y = -49.5;

const LOGO_STYLE = `
.radium-logo-mark{display:inline-flex;align-items:center;flex-shrink:0;line-height:0}
.radium-logo-wrap{display:inline-flex;align-items:center;gap:10px;user-select:none}
.radium-logo-wordmark{font-weight:650;letter-spacing:-0.03em;line-height:1;color:currentColor}
.radium-logo-anim .radium-logo-svg{transition:transform 420ms cubic-bezier(0.22,1,0.36,1)}
.radium-logo-anim .radium-logo-orbit{transform-origin:256px 256px;transition:transform 520ms cubic-bezier(0.22,1,0.36,1)}
.radium-logo-anim .radium-logo-glow{transition:opacity 420ms cubic-bezier(0.22,1,0.36,1)}
@media (prefers-reduced-motion: no-preference){
  .radium-logo-anim:hover .radium-logo-svg{transform:scale(1.035)}
  .radium-logo-anim:hover .radium-logo-orbit{transform:rotate(5deg)}
  .radium-logo-anim:hover .radium-logo-glow{opacity:1}
}
`;

export function Logo({ size = 28, className = '', showWordmark = false, animated = true }: LogoProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bgId = `radiumBg_${uid}`;
  const ambientId = `radiumAmb_${uid}`;
  const rimId = `radiumRim_${uid}`;
  const playId = `radiumPlay_${uid}`;
  const frontId = `radiumFront_${uid}`;
  const backId = `radiumBack_${uid}`;
  const glowId = `radiumGlow_${uid}`;
  const nodeId = `radiumNode_${uid}`;
  const clipId = `radiumClip_${uid}`;
  const maskId = `radiumMask_${uid}`;

  const svgElement = (
    <svg
      className="radium-logo-svg"
      width={size}
      height={size}
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={showWordmark ? undefined : 'img'}
      aria-label={showWordmark ? undefined : 'Radium'}
      aria-hidden={showWordmark ? true : undefined}
    >
      <defs>
        <radialGradient id={bgId} cx="30%" cy="16%" r="86%">
          <stop offset="0%" stopColor="#142921" />
          <stop offset="44%" stopColor="#0B1113" />
          <stop offset="100%" stopColor="#06080A" />
        </radialGradient>
        <radialGradient id={ambientId} cx="52%" cy="49%" r="44%">
          <stop offset="0%" stopColor="#4AF6A8" stopOpacity="0.24" />
          <stop offset="56%" stopColor="#1FC89C" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#0A0D10" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#A6FFD3" stopOpacity="0.48" />
          <stop offset="32%" stopColor="#4AF6A8" stopOpacity="0.16" />
          <stop offset="68%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#4AF6A8" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id={playId} x1="12%" y1="6%" x2="88%" y2="94%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="56%" stopColor="#E4FFF3" />
          <stop offset="100%" stopColor="#B0F7D6" />
        </linearGradient>
        <linearGradient id={frontId} gradientUnits="userSpaceOnUse" x1="-186" y1="0" x2="186" y2="0">
          <stop offset="0%" stopColor="#16C79A" />
          <stop offset="48%" stopColor="#4AF6A8" />
          <stop offset="100%" stopColor="#C8FF3E" />
        </linearGradient>
        <linearGradient id={backId} gradientUnits="userSpaceOnUse" x1="-186" y1="0" x2="186" y2="0">
          <stop offset="0%" stopColor="#16C79A" stopOpacity="1" />
          <stop offset="20%" stopColor="#22DAA1" stopOpacity="0.42" />
          <stop offset="50%" stopColor="#4AF6A8" stopOpacity="0.28" />
          <stop offset="80%" stopColor="#8EFD7A" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#C8FF3E" stopOpacity="1" />
        </linearGradient>
        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#D6FF6E" stopOpacity="0.82" />
          <stop offset="38%" stopColor="#4AF6A8" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#4AF6A8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={nodeId} cx="36%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="46%" stopColor="#C8FF3E" />
          <stop offset="100%" stopColor="#3DE89C" />
        </radialGradient>
        <clipPath id={clipId}>
          <path d={OUTER_TILE_PATH} />
        </clipPath>
        <mask id={maskId}>
          <rect width="512" height="512" fill="#FFFFFF" />
          <g className="radium-logo-orbit">
            <g transform="translate(256 256) rotate(-27)">
              <path d={FRONT_MASK_PATH} fill="#000000" />
              <circle cx={NODE_X} cy={NODE_Y} r="31" fill="#000000" />
            </g>
          </g>
        </mask>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path d={OUTER_TILE_PATH} fill={`url(#${bgId})`} />
        <rect className="radium-logo-glow" width="512" height="512" fill={`url(#${ambientId})`} opacity="0.88" />
        <circle cx="256" cy="256" r="154" fill="none" stroke="#4AF6A8" strokeOpacity="0.075" strokeWidth="1.5" />
        <g className="radium-logo-orbit">
          <g transform="translate(256 256) rotate(-27)">
            <path d={BACK_RIBBON_PATH} fill={`url(#${backId})`} />
            <circle cx={NODE_X} cy={NODE_Y} r="60" fill={`url(#${glowId})`} />
          </g>
        </g>
        <g mask={`url(#${maskId})`}>
          <path d={PLAY_PATH} fill={`url(#${playId})`} />
        </g>
        <g className="radium-logo-orbit">
          <g transform="translate(256 256) rotate(-27)">
            <path d={FRONT_RIBBON_PATH} fill={`url(#${frontId})`} />
            <circle cx={NODE_X} cy={NODE_Y} r="20.5" fill={`url(#${nodeId})`} />
          </g>
        </g>
      </g>
      <path d={RIM_TILE_PATH} fill="none" stroke={`url(#${rimId})`} strokeWidth="3" />
    </svg>
  );

  const rootClass = [
    showWordmark ? 'radium-logo-wrap' : 'radium-logo-mark',
    animated ? 'radium-logo-anim' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={rootClass}>
      {animated ? <style>{LOGO_STYLE}</style> : null}
      {svgElement}
      {showWordmark ? (
        <span className="radium-logo-wordmark" style={{ fontSize: Math.max(13, Math.round(size * 0.56)) }}>
          Radium
        </span>
      ) : null}
    </span>
  );
}
