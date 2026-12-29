const R = globalThis, W = R.ShadowRoot && (R.ShadyCSS === void 0 || R.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, q = /* @__PURE__ */ Symbol(), Z = /* @__PURE__ */ new WeakMap();
let pt = class {
  constructor(t, e, s) {
    if (this._$cssResult$ = !0, s !== q) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = t, this.t = e;
  }
  get styleSheet() {
    let t = this.o;
    const e = this.t;
    if (W && t === void 0) {
      const s = e !== void 0 && e.length === 1;
      s && (t = Z.get(e)), t === void 0 && ((this.o = t = new CSSStyleSheet()).replaceSync(this.cssText), s && Z.set(e, t));
    }
    return t;
  }
  toString() {
    return this.cssText;
  }
};
const vt = (r) => new pt(typeof r == "string" ? r : r + "", void 0, q), _t = (r, ...t) => {
  const e = r.length === 1 ? r[0] : t.reduce((s, i, n) => s + ((o) => {
    if (o._$cssResult$ === !0) return o.cssText;
    if (typeof o == "number") return o;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + o + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(i) + r[n + 1], r[0]);
  return new pt(e, r, q);
}, wt = (r, t) => {
  if (W) r.adoptedStyleSheets = t.map((e) => e instanceof CSSStyleSheet ? e : e.styleSheet);
  else for (const e of t) {
    const s = document.createElement("style"), i = R.litNonce;
    i !== void 0 && s.setAttribute("nonce", i), s.textContent = e.cssText, r.appendChild(s);
  }
}, G = W ? (r) => r : (r) => r instanceof CSSStyleSheet ? ((t) => {
  let e = "";
  for (const s of t.cssRules) e += s.cssText;
  return vt(e);
})(r) : r;
const { is: xt, defineProperty: At, getOwnPropertyDescriptor: St, getOwnPropertyNames: Et, getOwnPropertySymbols: kt, getPrototypeOf: Ct } = Object, j = globalThis, J = j.trustedTypes, Pt = J ? J.emptyScript : "", Tt = j.reactiveElementPolyfillSupport, k = (r, t) => r, V = { toAttribute(r, t) {
  switch (t) {
    case Boolean:
      r = r ? Pt : null;
      break;
    case Object:
    case Array:
      r = r == null ? r : JSON.stringify(r);
  }
  return r;
}, fromAttribute(r, t) {
  let e = r;
  switch (t) {
    case Boolean:
      e = r !== null;
      break;
    case Number:
      e = r === null ? null : Number(r);
      break;
    case Object:
    case Array:
      try {
        e = JSON.parse(r);
      } catch {
        e = null;
      }
  }
  return e;
} }, ft = (r, t) => !xt(r, t), X = { attribute: !0, type: String, converter: V, reflect: !1, useDefault: !1, hasChanged: ft };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), j.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let v = class extends HTMLElement {
  static addInitializer(t) {
    this._$Ei(), (this.l ??= []).push(t);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(t, e = X) {
    if (e.state && (e.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(t) && ((e = Object.create(e)).wrapped = !0), this.elementProperties.set(t, e), !e.noAccessor) {
      const s = /* @__PURE__ */ Symbol(), i = this.getPropertyDescriptor(t, s, e);
      i !== void 0 && At(this.prototype, t, i);
    }
  }
  static getPropertyDescriptor(t, e, s) {
    const { get: i, set: n } = St(this.prototype, t) ?? { get() {
      return this[e];
    }, set(o) {
      this[e] = o;
    } };
    return { get: i, set(o) {
      const d = i?.call(this);
      n?.call(this, o), this.requestUpdate(t, d, s);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(t) {
    return this.elementProperties.get(t) ?? X;
  }
  static _$Ei() {
    if (this.hasOwnProperty(k("elementProperties"))) return;
    const t = Ct(this);
    t.finalize(), t.l !== void 0 && (this.l = [...t.l]), this.elementProperties = new Map(t.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(k("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(k("properties"))) {
      const e = this.properties, s = [...Et(e), ...kt(e)];
      for (const i of s) this.createProperty(i, e[i]);
    }
    const t = this[Symbol.metadata];
    if (t !== null) {
      const e = litPropertyMetadata.get(t);
      if (e !== void 0) for (const [s, i] of e) this.elementProperties.set(s, i);
    }
    this._$Eh = /* @__PURE__ */ new Map();
    for (const [e, s] of this.elementProperties) {
      const i = this._$Eu(e, s);
      i !== void 0 && this._$Eh.set(i, e);
    }
    this.elementStyles = this.finalizeStyles(this.styles);
  }
  static finalizeStyles(t) {
    const e = [];
    if (Array.isArray(t)) {
      const s = new Set(t.flat(1 / 0).reverse());
      for (const i of s) e.unshift(G(i));
    } else t !== void 0 && e.push(G(t));
    return e;
  }
  static _$Eu(t, e) {
    const s = e.attribute;
    return s === !1 ? void 0 : typeof s == "string" ? s : typeof t == "string" ? t.toLowerCase() : void 0;
  }
  constructor() {
    super(), this._$Ep = void 0, this.isUpdatePending = !1, this.hasUpdated = !1, this._$Em = null, this._$Ev();
  }
  _$Ev() {
    this._$ES = new Promise((t) => this.enableUpdating = t), this._$AL = /* @__PURE__ */ new Map(), this._$E_(), this.requestUpdate(), this.constructor.l?.forEach((t) => t(this));
  }
  addController(t) {
    (this._$EO ??= /* @__PURE__ */ new Set()).add(t), this.renderRoot !== void 0 && this.isConnected && t.hostConnected?.();
  }
  removeController(t) {
    this._$EO?.delete(t);
  }
  _$E_() {
    const t = /* @__PURE__ */ new Map(), e = this.constructor.elementProperties;
    for (const s of e.keys()) this.hasOwnProperty(s) && (t.set(s, this[s]), delete this[s]);
    t.size > 0 && (this._$Ep = t);
  }
  createRenderRoot() {
    const t = this.shadowRoot ?? this.attachShadow(this.constructor.shadowRootOptions);
    return wt(t, this.constructor.elementStyles), t;
  }
  connectedCallback() {
    this.renderRoot ??= this.createRenderRoot(), this.enableUpdating(!0), this._$EO?.forEach((t) => t.hostConnected?.());
  }
  enableUpdating(t) {
  }
  disconnectedCallback() {
    this._$EO?.forEach((t) => t.hostDisconnected?.());
  }
  attributeChangedCallback(t, e, s) {
    this._$AK(t, s);
  }
  _$ET(t, e) {
    const s = this.constructor.elementProperties.get(t), i = this.constructor._$Eu(t, s);
    if (i !== void 0 && s.reflect === !0) {
      const n = (s.converter?.toAttribute !== void 0 ? s.converter : V).toAttribute(e, s.type);
      this._$Em = t, n == null ? this.removeAttribute(i) : this.setAttribute(i, n), this._$Em = null;
    }
  }
  _$AK(t, e) {
    const s = this.constructor, i = s._$Eh.get(t);
    if (i !== void 0 && this._$Em !== i) {
      const n = s.getPropertyOptions(i), o = typeof n.converter == "function" ? { fromAttribute: n.converter } : n.converter?.fromAttribute !== void 0 ? n.converter : V;
      this._$Em = i;
      const d = o.fromAttribute(e, n.type);
      this[i] = d ?? this._$Ej?.get(i) ?? d, this._$Em = null;
    }
  }
  requestUpdate(t, e, s, i = !1, n) {
    if (t !== void 0) {
      const o = this.constructor;
      if (i === !1 && (n = this[t]), s ??= o.getPropertyOptions(t), !((s.hasChanged ?? ft)(n, e) || s.useDefault && s.reflect && n === this._$Ej?.get(t) && !this.hasAttribute(o._$Eu(t, s)))) return;
      this.C(t, e, s);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(t, e, { useDefault: s, reflect: i, wrapped: n }, o) {
    s && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(t) && (this._$Ej.set(t, o ?? e ?? this[t]), n !== !0 || o !== void 0) || (this._$AL.has(t) || (this.hasUpdated || s || (e = void 0), this._$AL.set(t, e)), i === !0 && this._$Em !== t && (this._$Eq ??= /* @__PURE__ */ new Set()).add(t));
  }
  async _$EP() {
    this.isUpdatePending = !0;
    try {
      await this._$ES;
    } catch (e) {
      Promise.reject(e);
    }
    const t = this.scheduleUpdate();
    return t != null && await t, !this.isUpdatePending;
  }
  scheduleUpdate() {
    return this.performUpdate();
  }
  performUpdate() {
    if (!this.isUpdatePending) return;
    if (!this.hasUpdated) {
      if (this.renderRoot ??= this.createRenderRoot(), this._$Ep) {
        for (const [i, n] of this._$Ep) this[i] = n;
        this._$Ep = void 0;
      }
      const s = this.constructor.elementProperties;
      if (s.size > 0) for (const [i, n] of s) {
        const { wrapped: o } = n, d = this[i];
        o !== !0 || this._$AL.has(i) || d === void 0 || this.C(i, void 0, n, d);
      }
    }
    let t = !1;
    const e = this._$AL;
    try {
      t = this.shouldUpdate(e), t ? (this.willUpdate(e), this._$EO?.forEach((s) => s.hostUpdate?.()), this.update(e)) : this._$EM();
    } catch (s) {
      throw t = !1, this._$EM(), s;
    }
    t && this._$AE(e);
  }
  willUpdate(t) {
  }
  _$AE(t) {
    this._$EO?.forEach((e) => e.hostUpdated?.()), this.hasUpdated || (this.hasUpdated = !0, this.firstUpdated(t)), this.updated(t);
  }
  _$EM() {
    this._$AL = /* @__PURE__ */ new Map(), this.isUpdatePending = !1;
  }
  get updateComplete() {
    return this.getUpdateComplete();
  }
  getUpdateComplete() {
    return this._$ES;
  }
  shouldUpdate(t) {
    return !0;
  }
  update(t) {
    this._$Eq &&= this._$Eq.forEach((e) => this._$ET(e, this[e])), this._$EM();
  }
  updated(t) {
  }
  firstUpdated(t) {
  }
};
v.elementStyles = [], v.shadowRootOptions = { mode: "open" }, v[k("elementProperties")] = /* @__PURE__ */ new Map(), v[k("finalized")] = /* @__PURE__ */ new Map(), Tt?.({ ReactiveElement: v }), (j.reactiveElementVersions ??= []).push("2.1.2");
const F = globalThis, Q = (r) => r, O = F.trustedTypes, tt = O ? O.createPolicy("lit-html", { createHTML: (r) => r }) : void 0, gt = "$lit$", g = `lit$${Math.random().toFixed(9).slice(2)}$`, mt = "?" + g, Mt = `<${mt}>`, b = document, P = () => b.createComment(""), T = (r) => r === null || typeof r != "object" && typeof r != "function", K = Array.isArray, Ut = (r) => K(r) || typeof r?.[Symbol.iterator] == "function", L = `[ 	
\f\r]`, E = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, et = /-->/g, st = />/g, m = RegExp(`>|${L}(?:([^\\s"'>=/]+)(${L}*=${L}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), it = /'/g, rt = /"/g, yt = /^(?:script|style|textarea|title)$/i, Nt = (r) => (t, ...e) => ({ _$litType$: r, strings: t, values: e }), c = Nt(1), A = /* @__PURE__ */ Symbol.for("lit-noChange"), l = /* @__PURE__ */ Symbol.for("lit-nothing"), nt = /* @__PURE__ */ new WeakMap(), y = b.createTreeWalker(b, 129);
function bt(r, t) {
  if (!K(r) || !r.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return tt !== void 0 ? tt.createHTML(t) : t;
}
const Rt = (r, t) => {
  const e = r.length - 1, s = [];
  let i, n = t === 2 ? "<svg>" : t === 3 ? "<math>" : "", o = E;
  for (let d = 0; d < e; d++) {
    const a = r[d];
    let u, p, h = -1, _ = 0;
    for (; _ < a.length && (o.lastIndex = _, p = o.exec(a), p !== null); ) _ = o.lastIndex, o === E ? p[1] === "!--" ? o = et : p[1] !== void 0 ? o = st : p[2] !== void 0 ? (yt.test(p[2]) && (i = RegExp("</" + p[2], "g")), o = m) : p[3] !== void 0 && (o = m) : o === m ? p[0] === ">" ? (o = i ?? E, h = -1) : p[1] === void 0 ? h = -2 : (h = o.lastIndex - p[2].length, u = p[1], o = p[3] === void 0 ? m : p[3] === '"' ? rt : it) : o === rt || o === it ? o = m : o === et || o === st ? o = E : (o = m, i = void 0);
    const f = o === m && r[d + 1].startsWith("/>") ? " " : "";
    n += o === E ? a + Mt : h >= 0 ? (s.push(u), a.slice(0, h) + gt + a.slice(h) + g + f) : a + g + (h === -2 ? d : f);
  }
  return [bt(r, n + (r[e] || "<?>") + (t === 2 ? "</svg>" : t === 3 ? "</math>" : "")), s];
};
class M {
  constructor({ strings: t, _$litType$: e }, s) {
    let i;
    this.parts = [];
    let n = 0, o = 0;
    const d = t.length - 1, a = this.parts, [u, p] = Rt(t, e);
    if (this.el = M.createElement(u, s), y.currentNode = this.el.content, e === 2 || e === 3) {
      const h = this.el.content.firstChild;
      h.replaceWith(...h.childNodes);
    }
    for (; (i = y.nextNode()) !== null && a.length < d; ) {
      if (i.nodeType === 1) {
        if (i.hasAttributes()) for (const h of i.getAttributeNames()) if (h.endsWith(gt)) {
          const _ = p[o++], f = i.getAttribute(h).split(g), N = /([.?@])?(.*)/.exec(_);
          a.push({ type: 1, index: n, name: N[2], strings: f, ctor: N[1] === "." ? Ht : N[1] === "?" ? jt : N[1] === "@" ? zt : z }), i.removeAttribute(h);
        } else h.startsWith(g) && (a.push({ type: 6, index: n }), i.removeAttribute(h));
        if (yt.test(i.tagName)) {
          const h = i.textContent.split(g), _ = h.length - 1;
          if (_ > 0) {
            i.textContent = O ? O.emptyScript : "";
            for (let f = 0; f < _; f++) i.append(h[f], P()), y.nextNode(), a.push({ type: 2, index: ++n });
            i.append(h[_], P());
          }
        }
      } else if (i.nodeType === 8) if (i.data === mt) a.push({ type: 2, index: n });
      else {
        let h = -1;
        for (; (h = i.data.indexOf(g, h + 1)) !== -1; ) a.push({ type: 7, index: n }), h += g.length - 1;
      }
      n++;
    }
  }
  static createElement(t, e) {
    const s = b.createElement("template");
    return s.innerHTML = t, s;
  }
}
function S(r, t, e = r, s) {
  if (t === A) return t;
  let i = s !== void 0 ? e._$Co?.[s] : e._$Cl;
  const n = T(t) ? void 0 : t._$litDirective$;
  return i?.constructor !== n && (i?._$AO?.(!1), n === void 0 ? i = void 0 : (i = new n(r), i._$AT(r, e, s)), s !== void 0 ? (e._$Co ??= [])[s] = i : e._$Cl = i), i !== void 0 && (t = S(r, i._$AS(r, t.values), i, s)), t;
}
class Ot {
  constructor(t, e) {
    this._$AV = [], this._$AN = void 0, this._$AD = t, this._$AM = e;
  }
  get parentNode() {
    return this._$AM.parentNode;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  u(t) {
    const { el: { content: e }, parts: s } = this._$AD, i = (t?.creationScope ?? b).importNode(e, !0);
    y.currentNode = i;
    let n = y.nextNode(), o = 0, d = 0, a = s[0];
    for (; a !== void 0; ) {
      if (o === a.index) {
        let u;
        a.type === 2 ? u = new U(n, n.nextSibling, this, t) : a.type === 1 ? u = new a.ctor(n, a.name, a.strings, this, t) : a.type === 6 && (u = new Bt(n, this, t)), this._$AV.push(u), a = s[++d];
      }
      o !== a?.index && (n = y.nextNode(), o++);
    }
    return y.currentNode = b, i;
  }
  p(t) {
    let e = 0;
    for (const s of this._$AV) s !== void 0 && (s.strings !== void 0 ? (s._$AI(t, s, e), e += s.strings.length - 2) : s._$AI(t[e])), e++;
  }
}
class U {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(t, e, s, i) {
    this.type = 2, this._$AH = l, this._$AN = void 0, this._$AA = t, this._$AB = e, this._$AM = s, this.options = i, this._$Cv = i?.isConnected ?? !0;
  }
  get parentNode() {
    let t = this._$AA.parentNode;
    const e = this._$AM;
    return e !== void 0 && t?.nodeType === 11 && (t = e.parentNode), t;
  }
  get startNode() {
    return this._$AA;
  }
  get endNode() {
    return this._$AB;
  }
  _$AI(t, e = this) {
    t = S(this, t, e), T(t) ? t === l || t == null || t === "" ? (this._$AH !== l && this._$AR(), this._$AH = l) : t !== this._$AH && t !== A && this._(t) : t._$litType$ !== void 0 ? this.$(t) : t.nodeType !== void 0 ? this.T(t) : Ut(t) ? this.k(t) : this._(t);
  }
  O(t) {
    return this._$AA.parentNode.insertBefore(t, this._$AB);
  }
  T(t) {
    this._$AH !== t && (this._$AR(), this._$AH = this.O(t));
  }
  _(t) {
    this._$AH !== l && T(this._$AH) ? this._$AA.nextSibling.data = t : this.T(b.createTextNode(t)), this._$AH = t;
  }
  $(t) {
    const { values: e, _$litType$: s } = t, i = typeof s == "number" ? this._$AC(t) : (s.el === void 0 && (s.el = M.createElement(bt(s.h, s.h[0]), this.options)), s);
    if (this._$AH?._$AD === i) this._$AH.p(e);
    else {
      const n = new Ot(i, this), o = n.u(this.options);
      n.p(e), this.T(o), this._$AH = n;
    }
  }
  _$AC(t) {
    let e = nt.get(t.strings);
    return e === void 0 && nt.set(t.strings, e = new M(t)), e;
  }
  k(t) {
    K(this._$AH) || (this._$AH = [], this._$AR());
    const e = this._$AH;
    let s, i = 0;
    for (const n of t) i === e.length ? e.push(s = new U(this.O(P()), this.O(P()), this, this.options)) : s = e[i], s._$AI(n), i++;
    i < e.length && (this._$AR(s && s._$AB.nextSibling, i), e.length = i);
  }
  _$AR(t = this._$AA.nextSibling, e) {
    for (this._$AP?.(!1, !0, e); t !== this._$AB; ) {
      const s = Q(t).nextSibling;
      Q(t).remove(), t = s;
    }
  }
  setConnected(t) {
    this._$AM === void 0 && (this._$Cv = t, this._$AP?.(t));
  }
}
class z {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(t, e, s, i, n) {
    this.type = 1, this._$AH = l, this._$AN = void 0, this.element = t, this.name = e, this._$AM = i, this.options = n, s.length > 2 || s[0] !== "" || s[1] !== "" ? (this._$AH = Array(s.length - 1).fill(new String()), this.strings = s) : this._$AH = l;
  }
  _$AI(t, e = this, s, i) {
    const n = this.strings;
    let o = !1;
    if (n === void 0) t = S(this, t, e, 0), o = !T(t) || t !== this._$AH && t !== A, o && (this._$AH = t);
    else {
      const d = t;
      let a, u;
      for (t = n[0], a = 0; a < n.length - 1; a++) u = S(this, d[s + a], e, a), u === A && (u = this._$AH[a]), o ||= !T(u) || u !== this._$AH[a], u === l ? t = l : t !== l && (t += (u ?? "") + n[a + 1]), this._$AH[a] = u;
    }
    o && !i && this.j(t);
  }
  j(t) {
    t === l ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, t ?? "");
  }
}
class Ht extends z {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(t) {
    this.element[this.name] = t === l ? void 0 : t;
  }
}
class jt extends z {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(t) {
    this.element.toggleAttribute(this.name, !!t && t !== l);
  }
}
class zt extends z {
  constructor(t, e, s, i, n) {
    super(t, e, s, i, n), this.type = 5;
  }
  _$AI(t, e = this) {
    if ((t = S(this, t, e, 0) ?? l) === A) return;
    const s = this._$AH, i = t === l && s !== l || t.capture !== s.capture || t.once !== s.once || t.passive !== s.passive, n = t !== l && (s === l || i);
    i && this.element.removeEventListener(this.name, this, s), n && this.element.addEventListener(this.name, this, t), this._$AH = t;
  }
  handleEvent(t) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, t) : this._$AH.handleEvent(t);
  }
}
class Bt {
  constructor(t, e, s) {
    this.element = t, this.type = 6, this._$AN = void 0, this._$AM = e, this.options = s;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(t) {
    S(this, t);
  }
}
const Lt = F.litHtmlPolyfillSupport;
Lt?.(M, U), (F.litHtmlVersions ??= []).push("3.3.3");
const It = (r, t, e) => {
  const s = e?.renderBefore ?? t;
  let i = s._$litPart$;
  if (i === void 0) {
    const n = e?.renderBefore ?? null;
    s._$litPart$ = i = new U(t.insertBefore(P(), n), n, void 0, e ?? {});
  }
  return i._$AI(r), i;
};
const Y = globalThis;
class x extends v {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const t = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= t.firstChild, t;
  }
  update(t) {
    const e = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(t), this._$Do = It(e, this.renderRoot, this.renderOptions);
  }
  connectedCallback() {
    super.connectedCallback(), this._$Do?.setConnected(!0);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._$Do?.setConnected(!1);
  }
  render() {
    return A;
  }
}
x._$litElement$ = !0, x.finalized = !0, Y.litElementHydrateSupport?.({ LitElement: x });
const Vt = Y.litElementPolyfillSupport;
Vt?.({ LitElement: x });
(Y.litElementVersions ??= []).push("4.2.2");
const D = "Unassigned", C = [
  {
    key: "suspect",
    status: "suspect_battery",
    title: "Suspect battery",
    collapsible: !0,
    defaultCollapsed: !1,
    alwaysVisible: !1
  },
  {
    key: "dry",
    status: "dry",
    title: "Too dry",
    collapsible: !0,
    defaultCollapsed: !1,
    alwaysVisible: !0
  },
  {
    key: "no_data",
    status: "no_data",
    title: "No data",
    collapsible: !0,
    defaultCollapsed: !1,
    alwaysVisible: !1
  },
  {
    key: "healthy",
    status: "healthy",
    title: "Well watered",
    collapsible: !0,
    defaultCollapsed: !0,
    alwaysVisible: !1
  }
];
function B(r) {
  if (!r)
    return null;
  const t = Number(r.state);
  return Number.isFinite(t) ? t : null;
}
function H(r) {
  return r.area_name ?? D;
}
function ot(r, t) {
  return r.localeCompare(t, void 0, { sensitivity: "base" });
}
function Dt(r, t, e) {
  const s = H(r), i = H(t);
  if (s !== i)
    return s === D ? 1 : i === D ? -1 : ot(s, i);
  const n = e(r), o = e(t);
  if (n === null || o === null) {
    if (n !== o)
      return n === null ? 1 : -1;
  } else if (n !== o)
    return n - o;
  return ot(r.label, t.label);
}
function Wt(r, t) {
  const e = {
    suspect: [],
    dry: [],
    no_data: [],
    healthy: []
  };
  for (const s of r) {
    const i = C.find((n) => n.status === s.status);
    i !== void 0 && e[i.key].push(s);
  }
  for (const s of C)
    e[s.key].sort((i, n) => Dt(i, n, t));
  return e;
}
function qt(r) {
  const t = [];
  for (const e of r) {
    const s = H(e), i = t[t.length - 1];
    i !== void 0 && i.area === s ? i.plants.push(e) : t.push({ area: s, plants: [e] });
  }
  return t;
}
function at(r) {
  if (r === null)
    return "—";
  const t = Math.round(r * 10) / 10;
  return `${Number.isInteger(t) ? t : t.toFixed(1)} %`;
}
function lt(r) {
  if (!r)
    return "unknown";
  const t = new Date(r);
  return Number.isNaN(t.getTime()) ? "unknown" : new Intl.DateTimeFormat(void 0, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(t);
}
function I(r, t = "—") {
  if (!r)
    return t;
  const e = B(r);
  if (e === null)
    return t;
  const s = typeof r.attributes.unit_of_measurement == "string" ? r.attributes.unit_of_measurement : "", i = Math.round(e * 10) / 10;
  return s ? `${i} ${s}` : String(i);
}
function dt(r) {
  return B(r) === null;
}
const Ft = 1;
function Kt(r, t) {
  if (r.battery_entity_id === null)
    return !1;
  const e = B(t) ?? r.battery.last_value;
  return e !== null && e <= Ft;
}
const ct = 1, $ = 2, $t = "watering-project:", ht = "watering-project-panel", Yt = "Watering Project", ut = `${$t}view`;
class Zt extends x {
  constructor() {
    super(...arguments), this._view = "list";
  }
  static {
    this.properties = {
      hass: { attribute: !1 },
      _view: { state: !0 }
    };
  }
  static {
    this.styles = _t`
    :host {
      display: block;
      height: 100%;
      background: var(--primary-background-color);
    }

    .toolbar {
      display: flex;
      align-items: center;
      gap: 4px;
      height: var(--header-height, 56px);
      padding: 0 12px 0 4px;
      box-sizing: border-box;
      background: var(--app-header-background-color, var(--primary-background-color));
      color: var(--app-header-text-color, var(--primary-text-color));
      border-bottom: var(--app-header-border-bottom, none);
    }

    .back {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: none;
      width: 40px;
      height: 40px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: none;
      color: inherit;
      cursor: pointer;
    }

    .back:hover {
      background: var(--hover-color, rgba(0, 0, 0, 0.06));
    }

    .back:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: -2px;
    }

    .back svg {
      width: 24px;
      height: 24px;
      fill: currentColor;
    }

    .title {
      font-size: var(--ha-font-size-xl, 1.375rem);
      font-weight: var(--ha-font-weight-normal, 400);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .view-toggle {
      display: inline-flex;
      flex: none;
      margin-left: auto;
      border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
      border-radius: 16px;
      overflow: hidden;
    }

    .view-button {
      padding: 6px 14px;
      border: none;
      background: none;
      color: var(--secondary-text-color);
      font: inherit;
      font-size: var(--ha-font-size-s, 0.875rem);
      cursor: pointer;
    }

    .view-button:hover {
      background: var(--secondary-background-color, rgba(0, 0, 0, 0.04));
      color: var(--primary-text-color);
    }

    /* The pressed state is text + fill + accent bar, not white-on-primary:
       HA's light theme primary (#03a9f4) with white text is ~2.6:1, under AA,
       and this is the only control in the panel carrying mode state. */
    .view-button[aria-pressed="true"] {
      background: var(--secondary-background-color, rgba(0, 0, 0, 0.08));
      color: var(--primary-text-color);
      font-weight: 600;
      box-shadow: inset 0 -2px 0 var(--primary-color, #03a9f4);
    }

    /* Dark on light / light on dark in both themes; the ring sits inside the
       button because .view-toggle clips anything outside its rounded box. */
    .view-button:focus-visible {
      outline: 2px solid var(--primary-text-color, #212121);
      outline-offset: -2px;
    }

    .content {
      height: calc(100% - var(--header-height, 56px));
      overflow: auto;
    }

    watering-project-card {
      display: block;
    }
  `;
  }
  connectedCallback() {
    super.connectedCallback(), this._view = this._storedView();
  }
  render() {
    return c`
      <header class="toolbar">
        <button class="back" type="button" aria-label="Back" title="Back" @click=${this._back}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
          </svg>
        </button>
        <span class="title">${Yt}</span>
        <div class="view-toggle" role="group" aria-label="View mode">
          <button
            class="view-button"
            type="button"
            data-view="list"
            aria-pressed=${this._view === "list" ? "true" : "false"}
            @click=${() => this._setView("list")}
          >
            List
          </button>
          <button
            class="view-button"
            type="button"
            data-view="cards"
            aria-pressed=${this._view === "cards" ? "true" : "false"}
            @click=${() => this._setView("cards")}
          >
            Cards
          </button>
        </div>
      </header>
      <div class="content">
        <watering-project-card .hass=${this.hass} .view=${this._view}></watering-project-card>
      </div>
    `;
  }
  _storedView() {
    try {
      return window.localStorage.getItem(ut) === "cards" ? "cards" : "list";
    } catch {
      return "list";
    }
  }
  _setView(t) {
    if (this._view !== t) {
      this._view = t;
      try {
        window.localStorage.setItem(ut, t);
      } catch {
      }
    }
  }
  _back() {
    window.history.back();
  }
}
const w = "watering-project-card", Gt = "watering_project/subscribe";
let Jt = 0;
function Xt(r) {
  if (typeof r != "object" || r === null)
    return !1;
  const t = r;
  return typeof t.schema_version == "number" && Array.isArray(t.plants) && typeof t.summary == "object" && t.summary !== null && Array.isArray(t.excluded);
}
function Qt(r) {
  if (typeof r != "object" || r === null)
    return "";
  const t = r.code;
  return typeof t == "string" ? t : "";
}
function te(r) {
  if (r instanceof Error)
    return r.message;
  if (typeof r == "object" && r !== null) {
    const t = r.message;
    if (typeof t == "string")
      return t;
  }
  return String(r);
}
class ee extends x {
  constructor() {
    super(...arguments), this.view = "list", this._connection = { kind: "connecting" }, this._expanded = /* @__PURE__ */ new Set(), this._collapsed = /* @__PURE__ */ new Map(), this._memo = "", this._payloadSeq = 0, this._subscribing = !1, this._uid = `wp-${Jt += 1}`;
  }
  static {
    this.properties = {
      _payload: { state: !0 },
      _connection: { state: !0 },
      _expanded: { state: !0 },
      _collapsed: { state: !0 },
      view: { attribute: !1 }
    };
  }
  setConfig(t) {
    if (!t || t.type !== `custom:${w}`)
      throw new Error(`Card type must be custom:${w}`);
    this._config = { ...t }, this._initCollapseState();
  }
  getCardSize() {
    const t = this._payload?.plants.length ?? 0;
    return 2 + C.length + Math.ceil(t / 2);
  }
  getGridOptions() {
    return { columns: 12, min_columns: 6, min_rows: 2 };
  }
  get hass() {
    return this._hassValue;
  }
  set hass(t) {
    const e = this._hassValue;
    if (this._hassValue = t, t === void 0)
      return;
    const s = this._signature(t);
    e !== void 0 && s === this._memo || (this._memo = s, this.requestUpdate(), e === void 0 && this._subscribe(t));
  }
  connectedCallback() {
    super.connectedCallback(), this._initCollapseState(), this._hassValue !== void 0 && this._unsub === void 0 && this._subscribe(this._hassValue);
  }
  disconnectedCallback() {
    this._teardown(), super.disconnectedCallback();
  }
  render() {
    const t = this._payload;
    if (this._connection.kind === "not_loaded")
      return this._frame(
        this._statusRow(
          "Watering Project is not loaded.",
          "The integration has no active config entry. Add it under Settings → Devices & services.",
          !0
        )
      );
    if (this._connection.kind === "error")
      return this._frame(
        this._statusRow("Could not load plant status.", this._connection.message, !0)
      );
    if (t === void 0)
      return this._frame(this._statusRow("Loading plant status…", "", !1));
    if (t.schema_version < ct || t.schema_version > $) {
      const e = t.schema_version, s = e > $ ? `The integration sent payload schema ${e}, this card bundle reads up to ${$}. The browser is running an older card — reload the page.` : `The integration sent payload schema ${e}, this card bundle reads schemas ${ct} to ${$}. The running integration is older than the installed files — restart Home Assistant to load the update.`;
      return this._frame(
        this._statusRow("Card and integration versions do not match.", s, !1)
      );
    }
    return t.plants.length === 0 ? this._frame(c`
        <div class="status">
          <p class="status-title">No plants found.</p>
          <p class="status-detail">
            Add Zigbee moisture sensors with a moisture device class, or adjust the
            included and excluded devices in the integration options.
          </p>
        </div>
      `) : this._frame(c`
      ${t.schema_version < $ ? c`<p class="notice" role="status">
            The integration is still on the previous version (payload schema ${t.schema_version},
            this card reads ${$}). Restart Home Assistant to finish the update.
          </p>` : l}
      ${this._config?.title ? c`<h2 class="card-title">${this._config.title}</h2>` : l}
      ${C.map((e) => this._renderSection(e, t))}
      ${this._renderExcluded(t)}
    `);
  }
  // -- subscription ----------------------------------------------------------
  async _subscribe(t) {
    if (this._subscribing)
      return;
    const e = t.connection;
    if (e?.subscribeMessage === void 0) {
      this._setConnection({ kind: "error", message: "Websocket connection unavailable." });
      return;
    }
    this._subscribing = !0;
    try {
      const s = await e.subscribeMessage(
        (i) => this._handleMessage(i),
        { type: Gt }
      );
      typeof s == "function" && (this._unsub = s);
    } catch (s) {
      const i = Qt(s), n = te(s);
      i === "not_loaded" || n.includes("not_loaded") ? this._setConnection({ kind: "not_loaded" }) : this._setConnection({ kind: "error", message: n });
    } finally {
      this._subscribing = !1;
    }
  }
  _handleMessage(t) {
    if (!Xt(t)) {
      this._setConnection({
        kind: "error",
        message: "The integration sent a payload this card cannot read."
      });
      return;
    }
    this._payload = t, this._payloadSeq += 1, this._setConnection({ kind: "ready" }), this._refreshMemo(), this.requestUpdate();
  }
  _retry() {
    this._teardown();
    const t = this._hassValue;
    this._setConnection({ kind: "connecting" }), t !== void 0 && this._subscribe(t);
  }
  _teardown() {
    const t = this._unsub;
    this._unsub = void 0, t !== void 0 && t();
  }
  _setConnection(t) {
    this._connection = t, this._refreshMemo(), this.requestUpdate();
  }
  // -- memoisation -----------------------------------------------------------
  /**
   * Cheap signature of everything the template reads from `hass`, plus the
   * payload generation. `last_reported` is deliberately absent: it moves on
   * no-op reports and would re-render the whole card for nothing.
   */
  _signature(t) {
    const e = [String(this._payloadSeq), this._connection.kind];
    for (const s of this._payload?.plants ?? [])
      e.push(this._entitySignature(t.states[s.moisture_entity_id])), s.battery_entity_id !== null && e.push(this._entitySignature(t.states[s.battery_entity_id])), s.temperature_entity_id !== null && e.push(this._entitySignature(t.states[s.temperature_entity_id]));
    return e.join("|");
  }
  _entitySignature(t) {
    if (t === void 0)
      return "-";
    const e = t.attributes.unit_of_measurement;
    return `${t.state}/${typeof e == "string" ? e : ""}`;
  }
  _refreshMemo() {
    this._hassValue !== void 0 && (this._memo = this._signature(this._hassValue));
  }
  // -- collapse state --------------------------------------------------------
  _storageKey() {
    const t = this._config?.id ?? (this._config === void 0 ? "panel" : void 0);
    return t === void 0 || t === "" ? void 0 : `${$t}${t}:collapsed`;
  }
  _initCollapseState() {
    const t = new Map(
      C.map((s) => [s.key, s.defaultCollapsed])
    ), e = this._storageKey();
    if (e !== void 0)
      try {
        const s = window.localStorage.getItem(e);
        if (s !== null) {
          const i = JSON.parse(s);
          if (typeof i == "object" && i !== null)
            for (const [n, o] of Object.entries(i))
              t.has(n) && t.set(n, o === !0);
        }
      } catch {
      }
    this._collapsed = t;
  }
  _persistCollapse() {
    const t = this._storageKey();
    if (t !== void 0)
      try {
        window.localStorage.setItem(t, JSON.stringify(Object.fromEntries(this._collapsed)));
      } catch {
      }
  }
  _toggleSection(t) {
    t.collapsible && (this._collapsed.set(t.key, !this._collapsed.get(t.key)), this._persistCollapse(), this.requestUpdate());
  }
  _togglePlant(t) {
    this._expanded.has(t.plant_id) ? this._expanded.delete(t.plant_id) : this._expanded.add(t.plant_id), this.requestUpdate();
  }
  // -- rendering -------------------------------------------------------------
  _frame(t) {
    return c`<ha-card><div class="content">${t}</div></ha-card>`;
  }
  _statusRow(t, e, s) {
    return c`
      <div class="status">
        <p class="status-title">${t}</p>
        ${e ? c`<p class="status-detail">${e}</p>` : l}
        ${s ? c`<button class="retry" @click=${() => this._retry()}>Retry</button>` : l}
      </div>
    `;
  }
  _liveMoisture(t) {
    const e = this._hassValue?.states[t.moisture_entity_id];
    return B(e) ?? t.moisture;
  }
  _renderSection(t, e) {
    const s = Wt(e.plants, (d) => this._liveMoisture(d))[t.key];
    if (s.length === 0 && !t.alwaysVisible)
      return l;
    const i = this._collapsed.get(t.key) === !0, n = `${this._uid}-${t.key}`, o = this.view === "cards";
    return c`
      <section class="section section-${t.key}" data-section=${t.key}>
        <button
          class="section-header"
          aria-expanded=${i ? "false" : "true"}
          aria-controls=${n}
          @click=${() => this._toggleSection(t)}
        >
          <span class="section-title">${t.title}</span>
          <span class="count">${s.length}</span>
          <span class="chevron" aria-hidden="true">${i ? "▸" : "▾"}</span>
        </button>
        <div class="section-body" id=${n} ?hidden=${i}>
          ${s.length === 0 ? c`<p class="section-empty">No plants.</p>` : qt(s).map(
      (d) => c`
                  <div class="room">
                    <h3 class="room-title">${d.area}</h3>
                    ${o ? c`<div class="plant-grid">
                          ${d.plants.map((a) => this._renderPlantCard(a))}
                        </div>` : d.plants.map((a) => this._renderPlant(a))}
                  </div>
                `
    )}
        </div>
      </section>
    `;
  }
  _detailsId(t) {
    return `${this._uid}-details-${t.plant_id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
  }
  _plantFlags(t) {
    const e = this._hassValue?.states ?? {}, s = t.battery_entity_id === null ? void 0 : e[t.battery_entity_id], i = t.temperature_entity_id === null ? void 0 : e[t.temperature_entity_id], n = t.temperature_entity_id !== null && dt(i), o = t.battery_entity_id !== null && (t.battery.never_reported || dt(s)), d = Kt(t, s);
    return {
      states: e,
      batteryState: s,
      temperatureState: i,
      temperatureUnknown: n,
      batteryUnknown: o,
      batteryLow: d,
      hasBadges: d || n || o,
      moisture: this._liveMoisture(t)
    };
  }
  _renderBadges(t) {
    return c`${t.batteryLow ? c`<span class="badge badge-warn" title="Battery reads 1 % or less"
            >low battery</span
          >` : l}${t.temperatureUnknown ? c`<span class="badge" title="Temperature unknown">temp?</span>` : l}${t.batteryUnknown ? c`<span class="badge" title="Battery value unknown">batt?</span>` : l}`;
  }
  _renderDetails(t, e) {
    return c`
      <dl class="details" id=${this._detailsId(t)}>
        <dt>Room</dt>
        <dd>${H(t)}</dd>
        <dt>Temperature</dt>
        <dd>${I(e.temperatureState)}</dd>
        <dt>Battery</dt>
        <dd>${I(e.batteryState)}</dd>
        <dt>Last reported</dt>
        <dd>
          ${lt(
      e.states[t.moisture_entity_id]?.last_reported ?? e.states[t.moisture_entity_id]?.last_updated
    )}
        </dd>
        <dt>Last watered</dt>
        <dd>
          <time datetime=${t.last_watered ?? l}
            >${lt(t.last_watered)}</time
          >
        </dd>
        ${t.zero_days !== null ? c`<dt>Battery flat for</dt>
              <dd>${t.zero_days} ${t.zero_days === 1 ? "day" : "days"}</dd>` : l}
      </dl>
    `;
  }
  _renderPlant(t) {
    const e = this._expanded.has(t.plant_id), s = this._plantFlags(t);
    return c`
      <div class="plant" data-plant-id=${t.plant_id}>
        <button
          class="plant-row"
          aria-expanded=${e ? "true" : "false"}
          aria-controls=${e ? this._detailsId(t) : l}
          data-status=${t.status}
          @click=${() => this._togglePlant(t)}
        >
          <span class="dot" aria-hidden="true"></span>
          <span class="plant-name">${t.label}</span>
          ${this._renderBadges(s)}
          <span class="sr-only">Moisture</span>
          <span class="moisture">${at(s.moisture)}</span>
        </button>
        ${e ? this._renderDetails(t, s) : l}
      </div>
    `;
  }
  _renderPlantCard(t) {
    const e = this._expanded.has(t.plant_id), s = this._plantFlags(t);
    return c`
      <div class="plant plant-card" data-plant-id=${t.plant_id}>
        <button
          class="plant-card-button"
          aria-expanded=${e ? "true" : "false"}
          aria-controls=${e ? this._detailsId(t) : l}
          data-status=${t.status}
          @click=${() => this._togglePlant(t)}
        >
          <span class="plant-card-head">
            <span class="dot" aria-hidden="true"></span>
            <span class="plant-name">${t.label}</span>
          </span>
          <span class="plant-card-values">
            <span class="sr-only">Moisture</span>
            <span class="moisture">${at(s.moisture)}</span>
            ${t.battery_entity_id === null ? l : c`<span class="sr-only">Battery</span
                  ><span class="battery" title="Battery"
                    >${I(s.batteryState)}</span
                  >`}
          </span>
          ${s.hasBadges ? c`<span class="plant-card-badges">${this._renderBadges(s)}</span>` : l}
        </button>
        ${e ? this._renderDetails(t, s) : l}
      </div>
    `;
  }
  _renderExcluded(t) {
    return t.excluded.length === 0 ? l : c`
      <details class="excluded">
        <summary>${t.excluded.length} device(s) excluded</summary>
        <ul>
          ${t.excluded.map(
      (e) => c`<li>${e.label} <span class="reason">${e.reason}</span></li>`
    )}
        </ul>
      </details>
    `;
  }
  static {
    this.styles = _t`
    :host {
      display: block;
    }

    .content {
      padding: 12px 16px 16px;
    }

    .notice {
      margin: 0 0 12px;
      padding: 6px 10px;
      border-left: 3px solid var(--warning-color, #ff9800);
      border-radius: 4px;
      background: var(--secondary-background-color, rgba(0, 0, 0, 0.04));
      color: var(--secondary-text-color);
      font-size: 0.85rem;
    }

    .card-title {
      margin: 4px 0 12px;
      font-size: 1.5rem;
      font-weight: 400;
      color: var(--primary-text-color);
    }

    .section + .section {
      border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
    }

    .section-header {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 10px 0;
      background: none;
      border: none;
      color: var(--primary-text-color);
      font: inherit;
      font-weight: 500;
      text-align: left;
      cursor: pointer;
    }

    .section-header:focus-visible,
    .plant-row:focus-visible,
    .retry:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }

    .count {
      padding: 1px 8px;
      border-radius: 10px;
      background: var(--secondary-background-color, rgba(0, 0, 0, 0.08));
      color: var(--secondary-text-color);
      font-size: 0.8rem;
    }

    .chevron {
      margin-left: auto;
      color: var(--secondary-text-color);
    }

    .section-suspect .section-title {
      color: var(--warning-color, #ff9800);
    }

    .section-dry .section-title {
      color: var(--error-color, #db4437);
    }

    .room-title {
      margin: 8px 0 2px;
      font-size: 0.8rem;
      font-weight: 500;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--secondary-text-color);
    }

    .plant-row {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 8px 0;
      background: none;
      border: none;
      color: var(--primary-text-color);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--success-color, #4caf50);
      flex: none;
    }

    [data-status="dry"] .dot {
      background: var(--error-color, #db4437);
    }

    [data-status="suspect_battery"] .dot {
      background: var(--warning-color, #ff9800);
    }

    [data-status="no_data"] .dot {
      background: var(--disabled-text-color, #9e9e9e);
    }

    .plant-name {
      /* The badges sit right after the name; the moisture value is what takes the
         remaining space (margin-left: auto), not the name. */
      flex: 0 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .moisture {
      margin-left: auto;
      font-variant-numeric: tabular-nums;
      color: var(--secondary-text-color);
    }

    /* Card view: a responsive grid per room. The 190 px minimum cell width
       decides how many columns fit (measured: 5 at a 1280 px viewport with the
       default 256 px sidebar, 3 at 900/700 px, 2 at 480 px), so the layout adapts
       without media queries. */
    .plant-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
      gap: 8px;
      align-items: start;
      margin-bottom: 8px;
    }

    .plant-card {
      border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
      border-radius: 8px;
      overflow: hidden;
    }

    .plant-card-button {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
      box-sizing: border-box;
      padding: 10px 12px;
      border: none;
      border-radius: 0;
      background: none;
      color: var(--primary-text-color);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .plant-card-button:hover {
      background: var(--secondary-background-color, rgba(0, 0, 0, 0.04));
    }

    .plant-card-button:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: -2px;
    }

    .plant-card-head {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .plant-card-values {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }

    .plant-card .moisture {
      margin-left: 0;
      color: var(--primary-text-color);
      font-size: 1.05rem;
    }

    .plant-card .battery {
      font-variant-numeric: tabular-nums;
      color: var(--secondary-text-color);
      font-size: 0.85rem;
    }

    .plant-card-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .plant-card .details {
      margin: 0 12px 10px;
    }

    /* A 190 px cell leaves little room for the value column: a long room name or
       timestamp must wrap instead of being clipped by the card's overflow. */
    .plant-card .details dd {
      overflow-wrap: anywhere;
    }

    /* Transient/hidden helper. Used for the value labels (Moisture / Battery) so
       the button's accessible name is not two unlabeled numbers. */
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .badge {
      padding: 0 6px;
      border-radius: 8px;
      border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
      color: var(--secondary-text-color);
      font-size: 0.7rem;
      line-height: 1.5;
      white-space: nowrap;
    }

    .badge-warn {
      border-color: var(--warning-color, #b26a00);
      color: var(--warning-color, #b26a00);
    }

    .details {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 2px 16px;
      margin: 0 0 8px 16px;
      font-size: 0.85rem;
    }

    .details dt {
      color: var(--secondary-text-color);
    }

    .details dd {
      margin: 0;
    }

    .section-empty,
    .status-detail {
      margin: 4px 0 8px;
      color: var(--secondary-text-color);
      font-size: 0.9rem;
    }

    .status-title {
      margin: 8px 0 4px;
      font-weight: 500;
    }

    .retry {
      margin-top: 4px;
      padding: 6px 14px;
      border-radius: 4px;
      border: 1px solid var(--primary-color, #03a9f4);
      background: none;
      color: var(--primary-color, #03a9f4);
      font: inherit;
      cursor: pointer;
    }

    .excluded {
      margin-top: 12px;
      border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
      padding-top: 8px;
      color: var(--secondary-text-color);
      font-size: 0.85rem;
    }

    .excluded summary {
      cursor: pointer;
    }

    .excluded ul {
      margin: 4px 0 0;
      padding-left: 20px;
    }

    .reason {
      opacity: 0.75;
    }

    [hidden] {
      display: none !important;
    }
  `;
  }
}
typeof window < "u" && typeof customElements < "u" && (customElements.get(w) || customElements.define(w, ee), customElements.get(ht) || customElements.define(ht, Zt), window.customCards = window.customCards ?? [], window.customCards.some((r) => r.type === w) || window.customCards.push({
  type: w,
  name: "Watering Project",
  description: "Plant moisture overview grouped by room, ordered by urgency.",
  preview: !1,
  documentationURL: "https://github.com/Mixermachine/WateringProject#readme"
}));
export {
  w as CARD_TYPE,
  Gt as SUBSCRIBE_TYPE,
  ee as WateringProjectCard
};
