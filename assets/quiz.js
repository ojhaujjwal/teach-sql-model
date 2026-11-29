/* Reusable quiz widget.
 *
 * Markup:
 *   <div class="quiz" data-quiz>
 *     <div class="quiz-head">
 *       <span>Check yourself</span>
 *       <span class="quiz-progress" data-progress></span>
 *     </div>
 *     <div class="quiz-question" data-correct="c">
 *       <p class="quiz-prompt">...</p>
 *       <div class="quiz-options">
 *         <button class="quiz-option" data-option="a"><span class="letter">A</span><span>...</span></button>
 *         ...
 *       </div>
 *       <p class="quiz-feedback" aria-live="polite"></p>
 *       <div class="quiz-explain" hidden>Why ...</div>
 *     </div>
 *   </div>
 *
 * Wrong answers can be retried; correct answers lock the question and reveal
 * the explanation.
 */
(function () {
  "use strict"

  function initQuiz(quiz) {
    const questions = Array.from(quiz.querySelectorAll(".quiz-question"))
    const progress = quiz.querySelector("[data-progress]")
    const total = questions.length
    let solved = 0

    function updateProgress() {
      if (progress) progress.textContent = solved + " of " + total + " correct"
    }

    questions.forEach(function (question) {
      const correct = question.getAttribute("data-correct")
      const feedback = question.querySelector(".quiz-feedback")
      const explain = question.querySelector(".quiz-explain")
      const options = Array.from(question.querySelectorAll(".quiz-option"))
      let done = false

      options.forEach(function (option) {
        option.addEventListener("click", function () {
          if (done) return

          const choice = option.getAttribute("data-option")
          if (choice === correct) {
            done = true
            option.classList.add("is-correct")
            option.setAttribute("aria-pressed", "true")
            options.forEach(function (other) {
              other.disabled = true
              if (other !== option) other.setAttribute("aria-disabled", "true")
            })
            if (feedback) {
              feedback.textContent = "Correct."
              feedback.className = "quiz-feedback good"
            }
            if (explain) explain.hidden = false
            solved += 1
            updateProgress()
          } else {
            option.classList.add("is-wrong")
            option.disabled = true
            if (feedback) {
              feedback.textContent = "Not quite. Try another option."
              feedback.className = "quiz-feedback bad"
            }
          }
        })
      })
    })

    updateProgress()
  }

  function boot() {
    document.querySelectorAll("[data-quiz]").forEach(initQuiz)
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot)
  } else {
    boot()
  }
})()
