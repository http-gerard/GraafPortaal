import React, { useEffect, useRef, useState } from 'react';
import { QuoteData } from '../types';
import { StudioGraafSlide } from '../data/studioGraafSkill';
import { Check, ArrowRight, Mail } from 'lucide-react';

interface StudioGraafSlideCanvasProps {
  slide: StudioGraafSlide;
  slideIndex: number;
  totalSlides: number;
  quote: QuoteData;
  compact?: boolean;
}

const SLIDE_W = 1920;
const SLIDE_H = 1080;

const FONT_HEADING = "'Montserrat', sans-serif";
const FONT_BODY = "'Inter', system-ui, sans-serif";

const fmtEur = (n: number) =>
  '€' +
  new Intl.NumberFormat('nl-BE', {
    maximumFractionDigits: 0,
  }).format(Math.round(n || 0));

export const StudioGraafSlideCanvas: React.FC<StudioGraafSlideCanvasProps> = ({
  slide,
  slideIndex,
  totalSlides,
  quote,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.45);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setScale(w / SLIDE_W);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isDark = slide.theme === 'dark';
  const clientName = quote.client?.companyName || 'Klant';
  const selected = (quote.items || []).filter((i) => i.selected);
  const oneOffItems = selected.filter((i) => i.billingType === 'one_off' || i.billingType === 'hourly');
  const monthlyItems = selected.filter((i) => i.billingType === 'monthly');
  const yearlyItems = selected.filter((i) => i.billingType === 'yearly');

  const oneOffRaw = oneOffItems.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
  const discount =
    quote.overallDiscountType === 'percentage'
      ? oneOffRaw * ((Number(quote.overallDiscountValue) || 0) / 100)
      : Number(quote.overallDiscountValue) || 0;
  const oneOffTotal = Math.max(0, oneOffRaw - discount);
  const monthlyTotal = monthlyItems.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
  const yearlyTotal = yearlyItems.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);

  const bg = isDark ? '#14160f' : '#ebe8e0';
  const fg = isDark ? '#ffffff' : '#14160f';
  const mutedFg = isDark ? 'rgba(255,255,255,0.74)' : 'rgba(20,22,15,0.72)';
  const cardBg = isDark ? '#1f2217' : '#f6f4ee';
  const cardBorder = isDark ? '2px solid rgba(255,255,255,0.09)' : '2px solid rgba(20,22,15,0.09)';
  const lime = '#c1ed00';
  const darkInk = '#14160f';

  const showFooter = slide.kind !== 'cover' && slide.kind !== 'closing';
  const photoWidth = slide.kind === 'cover' || slide.kind === 'closing' ? 720 : 540;

  const LogoPair = () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
      <div
        style={{
          background: '#ffffff',
          borderRadius: 14,
          padding: '14px 26px',
          display: 'flex',
          alignItems: 'center',
          height: 76,
          boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
        }}
      >
        <img src="/logo.png" alt="Studio Graaf" style={{ height: 42, objectFit: 'contain' }} />
      </div>
      <span style={{ color: 'rgba(255,255,255,0.4)', fontSize: 28, fontWeight: 700, fontFamily: FONT_HEADING }}>
        ×
      </span>
      {quote.clientLogo ? (
        <div
          style={{
            background: '#ffffff',
            borderRadius: 14,
            padding: '12px 24px',
            display: 'flex',
            alignItems: 'center',
            height: 76,
            boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
          }}
        >
          <img src={quote.clientLogo} alt={clientName} style={{ height: 48, maxWidth: 260, objectFit: 'contain' }} />
        </div>
      ) : (
        <div
          style={{
            background: '#ffffff',
            color: darkInk,
            borderRadius: 14,
            padding: '0 28px',
            height: 76,
            display: 'flex',
            alignItems: 'center',
            fontFamily: FONT_HEADING,
            fontWeight: 800,
            fontSize: 24,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
          }}
        >
          {clientName}
        </div>
      )}
    </div>
  );

  const HeaderBlock = ({ large = false }: { large?: boolean }) => (
    <div style={{ marginBottom: large ? 32 : 34 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 14 }}>
        <span
          style={{
            display: 'inline-block',
            width: 56,
            height: 8,
            borderRadius: 99,
            background: lime,
            flexShrink: 0,
          }}
        />
        <span
          style={{
            fontFamily: FONT_HEADING,
            fontWeight: 700,
            fontSize: 22,
            letterSpacing: '4px',
            textTransform: 'uppercase',
            color: isDark ? lime : 'rgba(20,22,15,0.68)',
          }}
        >
          {slide.eyebrow}
        </span>
      </div>
      <h2
        style={{
          fontFamily: FONT_HEADING,
          fontWeight: 800,
          fontSize: large ? 72 : 54,
          lineHeight: 1.06,
          letterSpacing: '-0.015em',
          textTransform: 'uppercase',
          color: fg,
          margin: 0,
        }}
      >
        {slide.title}
      </h2>
      {slide.subtitle && (
        <p
          style={{
            fontFamily: FONT_BODY,
            fontWeight: 500,
            fontSize: large ? 30 : 26,
            lineHeight: 1.38,
            color: mutedFg,
            margin: '14px 0 0 0',
          }}
        >
          {slide.subtitle}
        </p>
      )}
    </div>
  );

  return (
    <div
      ref={wrapperRef}
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '16 / 9',
        borderRadius: 16,
        overflow: 'hidden',
        boxShadow: '0 20px 50px rgba(0,0,0,0.18)',
        background: bg,
        userSelect: 'none',
      }}
    >
      {/* Fixed 1920x1080 Studio Graaf Stage scaled cleanly to container width */}
      <div
        style={{
          width: SLIDE_W,
          height: SLIDE_H,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          background: bg,
          color: fg,
          fontFamily: FONT_BODY,
          display: 'flex',
          flexDirection: 'row',
          overflow: 'hidden',
        }}
      >
        {/* Left Edge-to-Edge Photo */}
        {slide.photo && slide.photoSide === 'left' && (
          <div style={{ width: photoWidth, height: SLIDE_H, flexShrink: 0, overflow: 'hidden' }}>
            <img
              src={slide.photo}
              alt="Studio Graaf"
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%' }}
            />
          </div>
        )}

        {/* Main Slide Content Column */}
        <div
          style={{
            flex: 1,
            minWidth: 0,
            height: SLIDE_H,
            padding: showFooter ? '68px 80px 44px 80px' : '72px 84px',
            display: 'flex',
            flexDirection: 'column',
            boxSizing: 'border-box',
          }}
        >
          {/* COVER SLIDE */}
          {slide.kind === 'cover' ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <LogoPair />
              <div style={{ margin: 'auto 0', paddingRight: 20 }}>
                <HeaderBlock large />
                <div
                  style={{
                    marginTop: 34,
                    display: 'inline-flex',
                    alignItems: 'center',
                    padding: '14px 30px',
                    borderRadius: 999,
                    background: lime,
                    color: darkInk,
                    fontFamily: FONT_HEADING,
                    fontWeight: 800,
                    fontSize: 24,
                    letterSpacing: '0.02em',
                  }}
                >
                  {clientName}
                </div>
              </div>
              <div style={{ fontSize: 22, fontWeight: 600, color: 'rgba(255,255,255,0.55)' }}>
                Studio Graaf · Herselt · Digitaal & Creatief Bureau
              </div>
            </div>
          ) : slide.kind === 'closing' ? (
            /* CLOSING SLIDE */
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <LogoPair />
              <div style={{ margin: 'auto 0', paddingRight: 20 }}>
                <HeaderBlock large />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 28 }}>
                  {(slide.nextSteps || []).slice(0, 4).map((step, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 24,
                        padding: '22px 28px',
                        borderRadius: 20,
                        background: i === 0 ? lime : cardBg,
                        border: i === 0 ? 'none' : cardBorder,
                        color: i === 0 ? darkInk : fg,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: FONT_HEADING,
                          fontWeight: 900,
                          fontSize: 28,
                          color: i === 0 ? darkInk : lime,
                          flexShrink: 0,
                        }}
                      >
                        0{i + 1}
                      </span>
                      <span style={{ fontSize: 25, fontWeight: 600, lineHeight: 1.32 }}>{step}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 24, fontWeight: 700, color: lime }}>
                <Mail size={26} />
                <span>{slide.subtitle || 'Warre Geerts · warre@studio-graaf.be'}</span>
              </div>
            </div>
          ) : (
            /* CONTENT SLIDES */
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              <HeaderBlock />

              {/* SITUATION 3x3 */}
              {slide.kind === 'situation' && (
                <div style={{ flex: 1, display: 'grid', gridTemplateRows: 'repeat(3, 1fr)', gap: 22, minHeight: 0 }}>
                  {(slide.situationRows || []).slice(0, 3).map((row, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 42px 1fr 42px 1fr',
                        alignItems: 'stretch',
                        gap: 12,
                      }}
                    >
                      <div
                        style={{
                          borderRadius: 20,
                          padding: '24px 28px',
                          background: cardBg,
                          border: cardBorder,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                        }}
                      >
                        <span style={{ fontFamily: FONT_HEADING, fontSize: 16, fontWeight: 800, letterSpacing: '2px', textTransform: 'uppercase', opacity: 0.55, marginBottom: 8 }}>
                          Vandaag
                        </span>
                        <p style={{ margin: 0, fontSize: 24, fontWeight: 600, lineHeight: 1.32 }}>{row.vandaag}</p>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.35 }}>
                        <ArrowRight size={30} />
                      </div>

                      <div
                        style={{
                          borderRadius: 20,
                          padding: '24px 28px',
                          background: lime,
                          color: darkInk,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                        }}
                      >
                        <span style={{ fontFamily: FONT_HEADING, fontSize: 16, fontWeight: 800, letterSpacing: '2px', textTransform: 'uppercase', opacity: 0.65, marginBottom: 8 }}>
                          Doel
                        </span>
                        <p style={{ margin: 0, fontSize: 24, fontWeight: 700, lineHeight: 1.32 }}>{row.doel}</p>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.35 }}>
                        <ArrowRight size={30} />
                      </div>

                      <div
                        style={{
                          borderRadius: 20,
                          padding: '24px 28px',
                          background: cardBg,
                          border: cardBorder,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                        }}
                      >
                        <span style={{ fontFamily: FONT_HEADING, fontSize: 16, fontWeight: 800, letterSpacing: '2px', textTransform: 'uppercase', opacity: 0.55, marginBottom: 8 }}>
                          Hoe we dat doen
                        </span>
                        <p style={{ margin: 0, fontSize: 24, fontWeight: 600, lineHeight: 1.32 }}>{row.hoe}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* SERVICE VALUE / HOSTING (3x2 cards) */}
              {(slide.kind === 'service_value' || slide.kind === 'host_single') && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 24, minHeight: 0 }}>
                  <div
                    style={{
                      flex: 1,
                      display: 'grid',
                      gridTemplateColumns: slide.photo ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)',
                      gridTemplateRows: slide.photo ? 'repeat(3, 1fr)' : 'repeat(2, 1fr)',
                      gap: 24,
                      minHeight: 0,
                    }}
                  >
                    {(slide.cards || []).slice(0, 6).map((c, idx) => {
                      const isAccent = idx === 0 && !slide.banner;
                      return (
                        <div
                          key={idx}
                          style={{
                            borderRadius: 20,
                            padding: '28px 32px',
                            background: isAccent ? lime : cardBg,
                            border: isAccent ? 'none' : cardBorder,
                            color: isAccent ? darkInk : fg,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                          }}
                        >
                          <div
                            style={{
                              fontFamily: FONT_HEADING,
                              fontWeight: 800,
                              fontSize: 28,
                              lineHeight: 1.18,
                              color: isAccent ? darkInk : isDark ? lime : darkInk,
                            }}
                          >
                            {c.title}
                          </div>
                          <p
                            style={{
                              margin: '12px 0 0 0',
                              fontSize: 24,
                              fontWeight: 500,
                              lineHeight: 1.36,
                              color: isAccent ? 'rgba(20,22,15,0.88)' : mutedFg,
                            }}
                          >
                            {c.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                  {slide.banner && (
                    <div
                      style={{
                        borderRadius: 18,
                        background: lime,
                        color: darkInk,
                        padding: '22px 32px',
                        fontFamily: FONT_HEADING,
                        fontWeight: 800,
                        fontSize: 24,
                        lineHeight: 1.3,
                      }}
                    >
                      {slide.banner}
                    </div>
                  )}
                </div>
              )}

              {/* SERVICE APPROACH (3 rows: dark/lime label + 4 tiles + lime banner) */}
              {slide.kind === 'service_approach' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 24, minHeight: 0 }}>
                  <div style={{ flex: 1, display: 'grid', gridTemplateRows: 'repeat(3, 1fr)', gap: 22, minHeight: 0 }}>
                    {(slide.rows || []).slice(0, 3).map((row, rIdx) => (
                      <div
                        key={rIdx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1.15fr 1fr 1fr 1fr 1fr',
                          gap: 18,
                        }}
                      >
                        <div
                          style={{
                            borderRadius: 20,
                            padding: '22px 26px',
                            background: isDark ? lime : darkInk,
                            color: isDark ? darkInk : '#ffffff',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                          }}
                        >
                          <span
                            style={{
                              fontFamily: FONT_HEADING,
                              fontWeight: 900,
                              fontSize: 22,
                              color: isDark ? darkInk : lime,
                            }}
                          >
                            {row.number}
                          </span>
                          <span
                            style={{
                              fontFamily: FONT_HEADING,
                              fontWeight: 800,
                              fontSize: 24,
                              lineHeight: 1.2,
                              marginTop: 6,
                            }}
                          >
                            {row.label}
                          </span>
                        </div>
                        {(row.items || []).slice(0, 4).map((it, iIdx) => (
                          <div
                            key={iIdx}
                            style={{
                              borderRadius: 20,
                              padding: '20px 22px',
                              background: cardBg,
                              border: cardBorder,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              textAlign: 'center',
                            }}
                          >
                            <span style={{ fontSize: 23, fontWeight: 700, lineHeight: 1.28 }}>{it}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                  {slide.banner && (
                    <div
                      style={{
                        borderRadius: 18,
                        background: lime,
                        color: darkInk,
                        padding: '22px 32px',
                        fontFamily: FONT_HEADING,
                        fontWeight: 800,
                        fontSize: 24,
                        lineHeight: 1.3,
                      }}
                    >
                      {slide.banner}
                    </div>
                  )}
                </div>
              )}

              {/* PLANNING */}
              {slide.kind === 'planning' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22, minHeight: 0 }}>
                  {(slide.planningSteps || []).slice(0, 5).map((ps, idx) => (
                    <div
                      key={idx}
                      style={{
                        borderRadius: 20,
                        padding: '24px 30px',
                        background: cardBg,
                        border: cardBorder,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 28,
                      }}
                    >
                      <div
                        style={{
                          padding: '14px 22px',
                          borderRadius: 14,
                          background: lime,
                          color: darkInk,
                          fontFamily: FONT_HEADING,
                          fontWeight: 900,
                          fontSize: 22,
                          minWidth: 140,
                          textAlign: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {ps.step}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: FONT_HEADING, fontWeight: 800, fontSize: 27, lineHeight: 1.2 }}>
                          {ps.title}
                        </div>
                        <div style={{ fontSize: 23, color: mutedFg, marginTop: 6, lineHeight: 1.35 }}>
                          {ps.detail}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* PROMISES & HONEST NOTES */}
              {slide.kind === 'promises' && (
                <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, minHeight: 0 }}>
                  <div
                    style={{
                      borderRadius: 24,
                      background: lime,
                      color: darkInk,
                      padding: '40px 44px',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <h3 style={{ fontFamily: FONT_HEADING, fontWeight: 900, fontSize: 30, textTransform: 'uppercase', margin: '0 0 28px 0' }}>
                      Wat we beloven
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                      {(slide.promisesLeft || []).map((p, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 16, fontSize: 25, fontWeight: 700, lineHeight: 1.35 }}>
                          <Check size={28} style={{ flexShrink: 0, marginTop: 4 }} />
                          <span>{p}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div
                    style={{
                      borderRadius: 24,
                      background: darkInk,
                      color: '#ffffff',
                      padding: '40px 44px',
                      display: 'flex',
                      flexDirection: 'column',
                      border: isDark ? cardBorder : 'none',
                    }}
                  >
                    <h3 style={{ fontFamily: FONT_HEADING, fontWeight: 900, fontSize: 30, textTransform: 'uppercase', color: lime, margin: '0 0 28px 0' }}>
                      Wat we eerlijk bespreken
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
                      {(slide.promisesRight || []).map((p, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 18, fontSize: 25, fontWeight: 500, lineHeight: 1.38, color: 'rgba(255,255,255,0.9)' }}>
                          <span style={{ width: 12, height: 12, borderRadius: 99, background: lime, flexShrink: 0, marginTop: 12 }} />
                          <span>{p}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* INVESTMENT */}
              {slide.kind === 'investment' && (() => {
                const oneOffDense = oneOffItems.length > 6;
                const oneOffItemSize = oneOffItems.length > 9 ? 18 : oneOffDense ? 21 : 25;
                const oneOffGap = oneOffItems.length > 9 ? 8 : oneOffDense ? 11 : 16;
                const recurringCount = monthlyItems.length + yearlyItems.length;
                const recDense = recurringCount > 6;
                const recItemSize = recurringCount > 9 ? 18 : recDense ? 21 : 25;
                const recGap = recurringCount > 9 ? 8 : recDense ? 11 : 16;

                return (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 24, minHeight: 0 }}>
                  {selected.length === 0 ? (
                    <div
                      style={{
                        flex: 1,
                        borderRadius: 24,
                        padding: '48px',
                        background: cardBg,
                        border: cardBorder,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 28,
                        fontWeight: 600,
                        color: mutedFg,
                      }}
                    >
                      Vink eerst diensten aan bij "1. Samenstellen" om de investering te tonen.
                    </div>
                  ) : (
                  <div
                    style={{
                      flex: 1,
                      display: 'grid',
                      gridTemplateColumns:
                        oneOffItems.length > 0 && (monthlyItems.length > 0 || yearlyItems.length > 0)
                          ? '1fr 1fr'
                          : '1fr',
                      gap: 32,
                      minHeight: 0,
                    }}
                  >
                    {oneOffItems.length > 0 && (
                      <div
                        style={{
                          borderRadius: 24,
                          padding: oneOffDense ? '28px 36px' : '36px 42px',
                          background: cardBg,
                          border: cardBorder,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          minHeight: 0,
                        }}
                      >
                        <div style={{ minHeight: 0, overflow: 'hidden' }}>
                          <div style={{ fontFamily: FONT_HEADING, fontSize: 18, fontWeight: 800, letterSpacing: '3px', textTransform: 'uppercase', opacity: 0.6, marginBottom: oneOffDense ? 14 : 24 }}>
                            Eenmalige investering
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: oneOffGap }}>
                            {oneOffItems.map((i) => {
                              const qty = Number(i.quantity) || 1;
                              return (
                                <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 20, fontSize: oneOffItemSize }}>
                                  <span style={{ fontWeight: 600 }}>
                                    {qty > 1 ? `${qty}× ` : ''}{i.name}
                                  </span>
                                  <span style={{ fontFamily: FONT_HEADING, fontWeight: 800, flexShrink: 0 }}>
                                    {Number(i.price) > 0 ? fmtEur((Number(i.price) || 0) * qty) : 'Te bevestigen'}
                                  </span>
                                </div>
                              );
                            })}
                            {discount > 0 && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 20, fontSize: oneOffItemSize, color: isDark ? '#fca5a5' : '#dc2626', paddingTop: 4 }}>
                                <span style={{ fontWeight: 700 }}>
                                  Korting{quote.overallDiscountType === 'percentage' ? ` (${quote.overallDiscountValue}%)` : ''}
                                </span>
                                <span style={{ fontFamily: FONT_HEADING, fontWeight: 800, flexShrink: 0 }}>
                                  − {fmtEur(discount)}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{ paddingTop: 20, marginTop: 18, borderTop: cardBorder, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexShrink: 0 }}>
                          <div>
                            <div style={{ fontSize: 19, opacity: 0.7, fontWeight: 600 }}>30% voorschot · 70% bij finale oplevering</div>
                            <div style={{ fontFamily: FONT_HEADING, fontSize: 24, fontWeight: 800, marginTop: 4 }}>Totaal eenmalig (excl. btw)</div>
                          </div>
                          <span style={{ fontFamily: FONT_HEADING, fontSize: 52, fontWeight: 900, color: isDark ? lime : darkInk, lineHeight: 1 }}>
                            {fmtEur(oneOffTotal)}
                          </span>
                        </div>
                      </div>
                    )}

                    {(monthlyItems.length > 0 || yearlyItems.length > 0) && (
                      <div
                        style={{
                          borderRadius: 24,
                          padding: recDense ? '28px 36px' : '36px 42px',
                          background: lime,
                          color: darkInk,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          minHeight: 0,
                        }}
                      >
                        <div style={{ minHeight: 0, overflow: 'hidden' }}>
                          <div style={{ fontFamily: FONT_HEADING, fontSize: 18, fontWeight: 800, letterSpacing: '3px', textTransform: 'uppercase', opacity: 0.7, marginBottom: recDense ? 14 : 24 }}>
                            {monthlyItems.length > 0 && yearlyItems.length > 0
                              ? 'Maandelijks & Jaarlijks'
                              : yearlyItems.length > 0
                              ? 'Jaarlijkse diensten'
                              : 'Maandelijkse diensten'}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: recGap }}>
                            {monthlyItems.map((i) => {
                              const qty = Number(i.quantity) || 1;
                              return (
                                <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 20, fontSize: recItemSize }}>
                                  <span style={{ fontWeight: 700 }}>{qty > 1 ? `${qty}× ` : ''}{i.name}</span>
                                  <span style={{ fontFamily: FONT_HEADING, fontWeight: 900, flexShrink: 0 }}>
                                    {fmtEur((Number(i.price) || 0) * qty)}/maand
                                  </span>
                                </div>
                              );
                            })}
                            {yearlyItems.map((i) => {
                              const qty = Number(i.quantity) || 1;
                              return (
                                <div key={i.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 20, fontSize: recItemSize }}>
                                  <span style={{ fontWeight: 700 }}>{qty > 1 ? `${qty}× ` : ''}{i.name}</span>
                                  <span style={{ fontFamily: FONT_HEADING, fontWeight: 900, flexShrink: 0 }}>
                                    {fmtEur((Number(i.price) || 0) * qty)}/jaar
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                        <div style={{ paddingTop: 20, marginTop: 18, borderTop: '2px solid rgba(20,22,15,0.18)', display: 'flex', flexDirection: 'column', gap: 12, flexShrink: 0 }}>
                          {monthlyTotal > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                              <span style={{ fontFamily: FONT_HEADING, fontSize: 24, fontWeight: 800 }}>Totaal maandelijks (excl. btw)</span>
                              <span style={{ fontFamily: FONT_HEADING, fontSize: 48, fontWeight: 900, lineHeight: 1 }}>
                                {fmtEur(monthlyTotal)}/maand
                              </span>
                            </div>
                          )}
                          {yearlyTotal > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                              <span style={{ fontFamily: FONT_HEADING, fontSize: 24, fontWeight: 800 }}>Totaal jaarlijks (excl. btw)</span>
                              <span style={{ fontFamily: FONT_HEADING, fontSize: 48, fontWeight: 900, lineHeight: 1 }}>
                                {fmtEur(yearlyTotal)}/jaar
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                  )}
                  <div style={{ fontSize: 21, fontWeight: 600, color: mutedFg }}>
                    Alle bedragen zijn excl. btw. Eventueel advertentiebudget wordt apart en rechtstreeks door Google en Meta gefactureerd.
                  </div>
                </div>
                );
              })()}

              {/* TERMS (2x3 grid) */}
              {slide.kind === 'terms' && (
                <div
                  style={{
                    flex: 1,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gridTemplateRows: 'repeat(2, 1fr)',
                    gap: 24,
                    minHeight: 0,
                  }}
                >
                  {(slide.termsBlocks || []).slice(0, 6).map((tb, idx) => (
                    <div
                      key={idx}
                      style={{
                        borderRadius: 20,
                        padding: '30px 34px',
                        background: cardBg,
                        border: cardBorder,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'flex-start',
                      }}
                    >
                      <div
                        style={{
                          fontFamily: FONT_HEADING,
                          fontWeight: 900,
                          fontSize: 26,
                          textTransform: 'uppercase',
                          letterSpacing: '0.03em',
                          color: isDark ? lime : darkInk,
                          marginBottom: 14,
                        }}
                      >
                        {tb.title}
                      </div>
                      <p style={{ margin: 0, fontSize: 23, fontWeight: 500, lineHeight: 1.4, color: mutedFg }}>
                        {tb.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* FIXED FOOTER ON CONTENT SLIDES */}
          {showFooter && (
            <div
              style={{
                marginTop: 28,
                paddingTop: 20,
                borderTop: isDark ? '1px solid rgba(255,255,255,0.16)' : '1px solid rgba(20,22,15,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 20,
                fontWeight: 700,
                color: mutedFg,
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <span
                  style={{
                    padding: '6px 14px',
                    borderRadius: 8,
                    background: lime,
                    color: darkInk,
                    fontFamily: FONT_HEADING,
                    fontWeight: 900,
                    fontSize: 17,
                    letterSpacing: '0.08em',
                  }}
                >
                  STUDIO GRAAF
                </span>
                <span>Voorstel {clientName}</span>
              </div>
              <span style={{ fontFamily: FONT_HEADING, fontWeight: 800 }}>
                {String(slideIndex + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
              </span>
            </div>
          )}
        </div>

        {/* Right Edge-to-Edge Photo */}
        {slide.photo && slide.photoSide !== 'left' && (
          <div style={{ width: photoWidth, height: SLIDE_H, flexShrink: 0, overflow: 'hidden' }}>
            <img
              src={slide.photo}
              alt="Studio Graaf"
              style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 20%' }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
