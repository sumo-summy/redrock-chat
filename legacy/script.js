// 1. 找到页面上的元素。
const messages = document.querySelector("#messages");
const form = document.querySelector("#chat-form");
const input = document.querySelector("#message-input");
const resetButton = document.querySelector("#reset-button");
const suggestions = document.querySelectorAll("[data-question]");

// 2. 在聊天区域添加一条消息。textContent 会把输入当成文字，不当作 HTML 执行。
function addMessage(role, text) {
  const message = document.createElement("div");
  message.className = `message ${role}`;

  const name = document.createElement("span");
  name.className = "message-name";
  name.textContent = role === "user" ? "你 · 开发者" : "陈先生 · 模拟客户";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;

  message.append(name, bubble);
  messages.append(message);
  messages.scrollTop = messages.scrollHeight;
}

// 3. 这里不是真实 AI：只按关键词选择预先写好的回答。
// 同一个问题可以命中多个主题；没有命中时，给出引导。
function getCustomerReply(question) {
  const replies = [];
  if (/谁|用户|人数|几个人|使用|规模/.test(question)) {
    replies.push("其实是给我们公司内部用的，总共 10 个人。现在工作消息都在微信群里，很容易被其他消息淹没。");
  }
  if (/功能|需求|核心|重要|第一版/.test(question)) {
    replies.push("第一版能让同事在一个群里发文字消息就行。文件和视频可以先不做，我更希望大家打开就会用。");
  }
  if (/预算|钱|费用|报价|成本/.test(question)) {
    replies.push("预算是 5000 元。如果不够，我们可以先缩小范围，把最需要的部分做出来。");
  }
  if (/时间|多久|上线|交付|下周|期限/.test(question)) {
    replies.push("我希望下周五先试用，不一定要一次做完。你可以告诉我，到时候能交付哪些功能吗？");
  }
  if (/登录|注册|账号/.test(question)) {
    replies.push("都是内部同事，先由管理员分配账号就可以，不需要手机号注册。");
  }
  if (/好的|明白|方案|建议|先做/.test(question) && replies.length === 0) {
    replies.push("听起来可以。你能具体列一下第一版要做的功能，以及暂时不做的部分吗？");
  }
  return replies.length > 0
    ? replies.join("\n\n")
    : "这个问题我们还需要再聊聊。（当前是关键词演示版，可以试着问我：使用人数、核心功能、预算、上线时间或登录方式。）";
}

// 4. 发送消息：先显示自己的话，再显示模拟客户的回复。
function sendMessage(text) {
  const question = text.trim();
  if (!question) return;
  addMessage("user", question);
  addMessage("customer", getCustomerReply(question));
  input.value = "";
  input.focus();
}

form.addEventListener("submit", (event) => {
  event.preventDefault(); // 阻止表单提交后刷新页面。
  sendMessage(input.value);
});

suggestions.forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.question));
});

// 5. 重新开始和首次打开页面，使用同一个初始化函数。
function startConversation() {
  messages.replaceChildren();
  input.value = "";
  addMessage("customer", "你好！我想给团队做一个简单的聊天工具，最好下周就能用上。你看能做吗？");
}

resetButton.addEventListener("click", startConversation);
startConversation();
