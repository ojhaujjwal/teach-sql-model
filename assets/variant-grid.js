/* Reusable variant-inclusion grid.
 *
 * Usage:
 *   VariantGrid.mount(document.querySelector("#grid"), {
 *     variants: ["select", "insert", "update", "json", "jsonCreate", "jsonUpdate"],
 *     fields: [
 *       { name: "id", decl: "Model.UuidV4Insert(TaskId)", answer: ["select", "insert", "update", "json"] }
 *     ]
 *   })
 *
 * The learner taps the cells where the field should appear, then checks.
 */
(function () {
  "use strict"

  function el(tag, className, text) {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }

  function mount(root, config) {
    if (!root) return

    const variants = config.variants
    const fields = config.fields

    const scroll = el("div", "vgrid-scroll")
    const table = el("table", "vgrid")

    const thead = document.createElement("thead")
    const headRow = document.createElement("tr")
    const fieldHead = el("th", "field-head", "Field declaration")
    fieldHead.scope = "col"
    headRow.appendChild(fieldHead)
    variants.forEach(function (variant) {
      const th = el("th", "", variant)
      th.scope = "col"
      headRow.appendChild(th)
    })
    thead.appendChild(headRow)
    table.appendChild(thead)

    const tbody = document.createElement("tbody")
    const cells = []

    fields.forEach(function (field) {
      const row = document.createElement("tr")
      const nameCell = el("td", "field")
      const code = el("code", "", field.name)
      const decl = el("span", "decl", field.decl)
      nameCell.appendChild(code)
      nameCell.appendChild(decl)
      row.appendChild(nameCell)

      variants.forEach(function (variant) {
        const cell = el("td")
        const button = el("button", "vg-cell")
        button.type = "button"
        button.setAttribute("aria-pressed", "false")
        button.setAttribute("aria-label", "Include " + field.name + " in " + variant)
        button.addEventListener("click", function () {
          button.setAttribute("aria-pressed", button.getAttribute("aria-pressed") === "true" ? "false" : "true")
          button.classList.remove("is-correct", "is-wrong", "is-missed")
          result.textContent = ""
          result.className = "vgrid-result"
        })
        cell.appendChild(button)
        row.appendChild(cell)
        cells.push({
          button: button,
          should: field.answer.indexOf(variant) !== -1
        })
      })

      tbody.appendChild(row)
    })

    table.appendChild(tbody)
    scroll.appendChild(table)

    const actions = el("div", "vgrid-actions")
    const check = el("button", "btn", "Check answers")
    check.type = "button"
    const clear = el("button", "btn ghost", "Clear")
    clear.type = "button"
    const result = el("p", "vgrid-result")
    result.setAttribute("aria-live", "polite")
    actions.appendChild(check)
    actions.appendChild(clear)
    actions.appendChild(result)

    const legend = el(
      "p",
      "vgrid-legend",
      "Tap a cell to mark that the field appears in that variant. ✓ = selected. After checking: green outline = missed, red = extra."
    )

    check.addEventListener("click", function () {
      let right = 0
      cells.forEach(function (cell) {
        const selected = cell.button.getAttribute("aria-pressed") === "true"
        cell.button.classList.remove("is-correct", "is-wrong", "is-missed")
        if (selected === cell.should) {
          right += 1
          if (selected) cell.button.classList.add("is-correct")
        } else if (selected) {
          cell.button.classList.add("is-wrong")
        } else {
          cell.button.classList.add("is-missed")
        }
      })
      const total = cells.length
      result.textContent = right + " of " + total + " cells correct."
      result.className = "vgrid-result " + (right === total ? "good" : "bad")
      if (right === total) {
        result.textContent = "All " + total + " cells correct. Now break one field and predict again."
      }
    })

    clear.addEventListener("click", function () {
      cells.forEach(function (cell) {
        cell.button.setAttribute("aria-pressed", "false")
        cell.button.classList.remove("is-correct", "is-wrong", "is-missed")
      })
      result.textContent = ""
      result.className = "vgrid-result"
    })

    root.appendChild(scroll)
    root.appendChild(actions)
    root.appendChild(legend)
  }

  window.VariantGrid = { mount: mount }
})()
