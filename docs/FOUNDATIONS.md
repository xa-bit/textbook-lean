# FOUNDATIONS — 全书公式的推导基底清单

本文档回答一个问题:**书中的公式是在怎样的基底上推导得到的,每一条基底被哪些 Lean 节点使用、状态如何。** 每条基底先给出公式,再给自然语言说明。

内容分两层:

1. **手工维护的叙述部分(§A–§E)**:按五个层级归纳全书的前提与假设。
2. **自动生成的清单(§F 之后,`<!-- AUTO -->` 标记内)**:由 `scripts/gen_foundations.py` 从两份 fixture 账本与两个工作区数据库生成——当前共 184 个 Lean 节点、176 个 kernel-verified。重新生成:`npm run gfd:foundations`。

阅读状态词汇:**kernel-verified** = Lean 核心通过;**语义通过/需修改** = 独立语义审核结果;**未形式化** = 仅有原文提取,无 Lean 节点。

**覆盖状态(当前)**:第 1 章 42/42、第 2 章 87/87、第 3 章 48/48 已有 kernel-verified Lean 节点;第 4–6 章、第 15–16 章仍有未形式化条目。

---

## §A 第一性原理(书中直接采用、不推导)

### A1. 质量守恒 → (3.1) 连续性方程

$$\frac{\partial \rho}{\partial t}+\frac{\partial}{\partial x}(\rho u)+\frac{\partial}{\partial y}(\rho v)+\frac{\partial}{\partial z}(\rho w)=0 \qquad (3.1)$$

Boussinesq 后代(体积守恒形式):

$$\frac{\partial u}{\partial x}+\frac{\partial v}{\partial y}+\frac{\partial w}{\partial z}=0 \qquad (3.19)$$

**说明**:流体质量既不凭空产生也不消失;三个方向通量的净不平衡恰好等于密度的时间变化率。书中(§3.1,行 2471)将其作为第一性原理直接陈述——"A necessary statement in fluid mechanics is that mass be conserved"——详细推导外引 Sturm (2001);达·芬奇给出过一维简化形式,三维微分形式归于欧拉;球面曲率项按全书约定略去。

**Lean 状态**(已按"精确摄动恒等式"方案形式化):

- (3.1) 本体:`mass_conservation_definition_3_1` — 第一性原理谓词(kernel-verified;第一性原理采纳,语义 changes_requested);
- **精确摄动恒等式**:`continuity_expansion_identity_3_1`(kernel-verified)— 由 (3.1) 与乘积法则纯代数推出 w0+s2+dL=0(w0=ρ0·div_u,s2=ρ′·div_u,dL=Dρ′/Dt),零近似;
- (3.19) 本体:`incompressibility_definition_3_19` + **`boussinesq_consequence_3_19`**(kernel-verified)— 采用显式公设 div_u=0(kind: approximation)后,精确恒等式给出 Dρ′/Dt = 0,即密度摄动随物质守恒;
- **ε-定量界**:`perturbation_div_bound_3_1`(kernel-verified)— 在显式小参数假设 |ρ′| ≤ ε·ρ0(ε < 1)下,|∇·u| ≤ |Dρ′/Dt|/(ρ0·(1−ε)) — "≪" 的严格化形态:不写 ≪,而写带 ε 的显式不等式假设与显式误差界;
- (3.1) 本身的雷诺输运/散度定理推导仍未形式化(如实保留)。

### A2. 动量平衡(牛顿第二定律,单位体积)→ (3.2)–(3.4)

$$\rho\left(\frac{du}{dt}+f_*w-fv\right)=-\frac{\partial p}{\partial x}+\frac{\partial\tau^{xx}}{\partial x}+\frac{\partial\tau^{xy}}{\partial y}+\frac{\partial\tau^{xz}}{\partial z} \qquad (3.2)$$

$$y:\ \rho\left(\frac{dv}{dt}+fu\right)=-\frac{\partial p}{\partial y}+\cdots \qquad (3.3)\qquad z:\ \rho\left(\frac{dw}{dt}-f_*u\right)=-\frac{\partial p}{\partial z}-\rho g+\cdots \qquad (3.4)$$

Boussinesq 形式(已形式化的谓词):

$$\frac{du}{dt}+f_*w-fv=-\frac{1}{\rho_0}\frac{\partial p}{\partial x}+\nu\nabla^2u \qquad (3.21)$$

$$\frac{dv}{dt}+fu=-\frac{1}{\rho_0}\frac{\partial p}{\partial y}+\nu\nabla^2v \qquad (3.22)\qquad \frac{dw}{dt}-f_*u=-\frac{1}{\rho_0}\frac{\partial p'}{\partial z}-\frac{\rho' g}{\rho_0}+\nu\nabla^2w \qquad (3.24)$$

**说明**:单位体积流体的加速度等于所受合力(压强梯度、黏性应力、重力、旋转系科氏与离心项)。旋转系科氏/离心项由第 2 章 (2.20) 的旋转坐标变换给出。

**Lean 状态**:已形式化: Boussinesq 形式 (3.21)、(3.22)、(3.24) 和完整应力形式的 (3.2)–(3.4) 均已作为定义性谓词 kernel-verified(`x/y/z_momentum_definition_3_2/3_3/3_4`,`x/y/z_momentum_primitive_definition_3_21/22/24`)。第 15 章的 (15.1)、(15.30b) 直接溯源于 (3.21)/(3.22)。

### A3. 热力学第一定律 → (3.10)–(3.12)

$$\frac{de}{dt}=Q-W \qquad (3.10)$$

$$\rho C_v\frac{dT}{dt}+p\left(\frac{\partial u}{\partial x}+\frac{\partial v}{\partial y}+\frac{\partial w}{\partial z}\right)=k_T\nabla^2T \qquad (3.12)$$

**说明**:单位质量内能的变化等于加热与做功之差;结合状态方程与不可压缩近似得到温度收支 (3.12)。

**Lean 状态**:已形式化: (3.10) `internal_energy_balance_definition_3_10`、(3.11) `temperature_equation_definition_3_11`、(3.12) `temperature_equation_definition_3_12` kernel-verified。

### A4. 状态方程 → (3.6)–(3.8)

$$\rho=\rho_0\left[1-\alpha(T-T_0)+\beta(S-S_0)\right] \quad (3.6)\qquad \rho=\frac{p}{RT} \quad (3.7)\qquad \rho=\frac{p}{RT(1+0.608q)} \quad (3.8)$$

**说明**:海水密度是温度、盐度的经验线性函数 (3.6);干空气服从理想气体律 (3.7);湿空气做修正 (3.8)。

**Lean 状态**:已形式化: (3.6) `equation_of_state_linear_definition_3_6`、(3.7) `ideal_gas_definition_3_7`、(3.8) `moist_ideal_gas_definition_3_8` kernel-verified。

### A5. 水汽/盐度守恒 → (3.16)–(3.17)

$$\frac{dS}{dt}=\kappa_S\nabla^2S \quad (3.16)\qquad \frac{dq}{dt}=\kappa_q\nabla^2q \quad (3.17)$$

**说明**:盐度与湿度随物质面输运并被分子扩散扩散。

**Lean 状态**:已形式化: (3.16) `salinity_diffusion_definition_3_16`、(3.17) `moisture_diffusion_definition_3_17` kernel-verified。

---

## §B 封闭与建模假设(书中的建模决定,非推导)

### B1. 湍流封闭:涡黏度/涡扩散率

$$\tau^{xx}=\mu\left(\frac{\partial u}{\partial x}+\frac{\partial u}{\partial x}\right),\quad \tau^{xy}=\mu\left(\frac{\partial u}{\partial y}+\frac{\partial v}{\partial x}\right),\ \dots \qquad (3.20)$$

$$q_x=-\mathcal{A}\frac{\partial c}{\partial x},\qquad q_y=-\mathcal{A}\frac{\partial c}{\partial y},\qquad q_z=-\kappa\frac{\partial c}{\partial z} \qquad (5.13)$$

**说明**:雷诺应力与小尺度通量被参数化为大尺度量的函数——动量用涡黏度 νE 或 𝒜,示踪剂用涡扩散率 κT、κ。这是**经验封闭假设**,不是推导结论。

**Lean 状态**:未作为独立假设节点形式化;(3.21)/(3.22)/(3.24)/(3.32) 的谓词把封闭后的形式当作定义记录。第 4 章 (4.8) 给出 𝒜 的尺度估计,未形式化。

### B2. Boussinesq 近似

$$\rho=\rho_0+\rho'(x,y,z,t),\qquad |\rho'|\ll\rho_0 \qquad (3.18)$$

**说明**:密度偏离参考值的部分远小于参考值,质量守恒化为体积守恒;隐藏代价是声波被消除。

**Lean 状态**:(3.19) 为 kernel-verified 谓词; (3.1)+(3.18) 的 Boussinesq 简化由 `continuity_expansion_identity_3_1`、`boussinesq_consequence_3_19` 与 `perturbation_div_bound_3_1` 覆盖(见 §A1)。

### B3. 静压压力分解

$$p=p_0+p',\qquad p_0(z)=P_0-\rho_0gz \qquad (3.23)$$

$$0=-\frac{1}{\rho_0}\frac{\partial p}{\partial z}-\frac{g\rho}{\rho_0} \qquad (4.19)\ \Longrightarrow\ \frac{\partial p}{\partial z}=-\rho g \quad \big((15.2)\text{ 形式,已证}\big)$$

**说明**:压力分解为静压背景场与小扰动;背景场满足纯静力平衡。

**Lean 状态**:`pressure_splitting_definition_3_23` 与 (4.19) 的谓词均 kernel-verified;`hydrostatic_balance_from_4_19` 是真推导——从 (4.19) 一步推出 pz=−ρg,即 (15.2) 的形式。

### B4. 边界条件 (4.28)–(4.37)

$$w=u\frac{\partial b}{\partial x}+v\frac{\partial b}{\partial y}\ \text{at the bottom} \qquad (4.28)$$

$$w=\frac{\partial\eta}{\partial t}+u\frac{\partial\eta}{\partial x}+v\frac{\partial\eta}{\partial y}\ \text{at}\ z=\eta \qquad (4.31)$$

$$p_{\mathrm{sea}}(z=0)=p_{\mathrm{atm}}+\rho_0g\eta \qquad (4.33)\qquad \rho_0\nu_E\left.\frac{\partial u}{\partial z}\right|_{\mathrm{surface}}=\tau^x \qquad (4.34)$$

**说明**:底边界地形跟随 (4.28)、自由表面运动学 (4.30)/(4.31) 与压力连续 (4.32)/(4.33)、风应力 (4.34)/(4.35)、热通量 (4.36)、盐度 (4.37)。

**Lean 状态**:全部未形式化(第 15 章链条隐式使用了刚盖/无应力等特例,未显式记录)。

---

## §C 各章理想化(问题设定层面的假设)

$$f=2\Omega\sin\varphi \quad (2.21)\qquad \frac{\partial u}{\partial z}=\frac{\partial v}{\partial z}=0 \quad (7.6)\qquad p_{z}=-\rho g \quad (7.4)$$

$$p=\rho_0g\eta \quad (7.18)\qquad q_z=-\kappa\frac{\partial c}{\partial z}=0\ \text{at}\ z=0,h \quad (5.17)$$

| 理想化 | 出处 | 使用它的链条 | Lean 状态 |
|---|---|---|---|
| f-平面(f = 常数,忽略 f*) | (7.6);f 由 (2.21) 给出 | 第 15 章全程;第 2 章 (2.23) | (2.21) 定义已验证;近似本身未显式形式化 |
| 静力近似(z-动量退化) | (7.4)、(4.20) | (15.2) | (4.19)/(4.20) 谓词已验证;(4.19) 含 pz=−ρg 真推导 |
| 1.5 层约化重力(上层 active、下层 inert) | §15.3 设定;(7.18) | (15.6)–(15.9)、(15.30) | (15.30a/c) 的 f 平面特化已验证;设定本身未形式化 |
| 半无限域/周期边界 | (5.17)、(5.18) | 第 5 章扩散解 | 未形式化 |
| 忽略球面曲率项 | §3.1 末 | 全书 | 未形式化 |

---

## §D 离散化假设(数值章节的建模决定)

$$\frac{d\bar{c}_i}{dt}+\frac{q_{i+1/2}-q_{i-1/2}}{\Delta x}=0 \quad (6.12)\qquad \tilde{c}_k^{n+1}=\tilde{c}_k^n+\mathrm{D}\left(\tilde{c}_{k+1}^n-2\tilde{c}_k^n+\tilde{c}_{k-1}^n\right) \quad (5.27)$$

$$\tilde{c}_i^{n+1}=\tilde{c}_i^n-\mathrm{C}\left(\tilde{c}_i^n-\tilde{c}_{i-1}^n\right) \quad (6.33)\qquad \tilde{c}_i^{n+1}=\tilde{c}_i^n-\mathrm{C}\left(\tilde{c}_i^n-\tilde{c}_{i-1}^n\right)-\cdots \quad (6.42)$$

| 离散化 | 出处 | Lean 节点与状态 |
|---|---|---|
| 有限体积单元平均与收支 | (3.34)–(3.37) | `cell_average_definition_3_34`、`finite_volume_balance_definition_3_35`、`integrated_balance_definition_3_33`(kernel-verified) |
| 显式/隐式/半隐式时间步 | (2.44)–(2.47) | 定义已形式化(2.44–2.47 及 2.24–2.26、2.30、2.32、2.35 等);**能量行为已证**:2.29(前向欧拉放大)、2.31(后向欧拉衰减)、2.33(半隐式比值)三条归纳真证明 |
| FTCS 显式扩散 + von Neumann 分析 | (5.27)、(5.34)、(5.35) | 更新定义 (5.27) 已验证;**5.34(放大因子)、5.35(D≤1/2 稳定性)真证明** |
| 隐式扩散 | (5.41)、(5.42) | **5.42(无条件稳定)真证明** |
| 蛙跳/迎风平流 | (6.21)、(6.33)、(6.27)、(6.29) | 6.33 已验证;**6.27 数值色散关系真证明**(实频形式);**6.29 精确色散恒等式 + 行波验证真证明** |
| TVD 限幅器 | (15.73)–(15.75) | 定义性节点已验证;TVD 充分性证明未完成 |
| (3.1)→(15.5) 的有限差分离散化 | §15.1 | `margules_relation_15_5`(kernel-verified;**用户批准的显式离散化近似**,语义 changes_requested) |

---

## §E Lean 形式化引入的数学条件

自然语言陈述:Lean 的实数除法处处有定义,故原文省略的非零分母条件(f≠0、ρ0≠0、Δx≠0、h≠0 等)以及偏导可微性假设,在 Lean 中必须显式列出。这类记录共 {math_count} 条(全账本见下方自动生成表),全部标注 `introducedDuringFormalization: true`,绝不进入结论的实质内容。

---

## §G 降级与不可形式化清单(统一浏览的理由)

以下条目无法完全 Lean 化,已按降级策略处理;网页"基底"页与下方自动生成表同步列出。

| 条目 | 书中出处 | 降级方式与理由 | 一级结论(已证) |
|---|---|---|---|
| (3.1) 的雷诺输运/散度定理推导 | §3.1(外引 Sturm 2001) | 书中亦不推导;采纳 (3.1) 为第一性原理前提谓词 | 摄动恒等式 w0+s2+dL=0(continuity_expansion_identity_3_1,已证) |
| (3.19) 体积守恒的量级论证 \|ρ′\|≪ρ0 | 行 2675–2687 | "≪" 不可直接形式化;改为显式公设 div_u=0(kind: approximation) | boussinesq_consequence_3_19:Dρ′/Dt=0(已证) |
| (5.16)–(5.19) 解的唯一性 | §5.4 | 需热方程唯一性理论(能量法),超出当前基础设施;降级为仅验证候选解满足 PDE | diffusion_solution_satisfies_5_16(已证) |
| (7.60)–(7.66) 共轭梯度收敛性 | §7.9 | 需线性代数谱理论;降级为算法定义节点(7.57/7.63/7.65 可后续形式化) | 未做 |
| 第 15 章 TVD 充分性(系数∈[0,1]⟹TVD) | (15.80)–(15.84) | 完整扫描论证复杂;已证最坏情形界与充分性半程 | 15.81/15.82/15.83/15.84(已证) |
| (2.9)/(2.10) 旋转系科氏项推导 | §2.3 | 刚体运动学形式化量大;采纳结果 (2.20) 为前提 | 未做(结果可采纳) |

## §F 自动生成部分

依赖它的节点清单由 fixture 账本程序化聚合;若手工编辑会被下次生成覆盖。

<!-- AUTO:BEGIN (generated by scripts/gen_foundations.py — do not edit by hand) -->

## 自动生成的节点清单(按章)

### 第 1 章(渐进工作区(第 1–6 章),35 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| (1.1) | `omega_definition_1_1` | kernel-verified(语义:需修改) | (1.1) |
| (1.10) | `derivative_as_limit_1_10` | kernel+语义通过(语义通过) | (1.10) |
| (1.11) | `forward_difference_definition_1_11` | kernel-verified(语义:需修改) | (1.11) |
| (1.12) | `taylor_cubic_exact_1_12` | kernel-verified(语义:需修改) | (1.12) |
| (1.13) | `forward_difference_error_1_13` | kernel-verified(语义:需修改) | (1.13) |
| (1.14) | `time_step_smallness_definition_1_14` | kernel-verified(语义:需修改) | (1.14) |
| (1.15) | `forward_difference_error_1_15` | kernel-verified(语义:需修改) | (1.15) |
| (1.16) | `grid_spacing_smallness_definition_1_16` | kernel-verified(语义:需修改) | (1.16) |
| (1.17) | `grid_points_definition_1_17` | kernel+语义通过(语义通过) | (1.17) |
| (1.18) | `time_steps_definition_1_18` | kernel+语义通过(语义通过) | (1.18) |
| (1.19) | `taylor_expansion_1_19` | kernel+语义通过(语义通过) | (1.19) |
| (1.2) | `omega_definition_1_2` | kernel+语义通过(语义通过) | (1.2) |
| (1.20) | `taylor_expansion_1_20` | kernel+语义通过(语义通过) | (1.20) |
| (1.21) | `backward_difference_definition_1_21` | kernel-verified(语义:需修改) | (1.21) |
| (1.22) | `centered_difference_definition_1_22` | kernel-verified(语义:需修改) | (1.22) |
| (1.23) | `sinusoid_definition_1_23` | kernel-verified(语义:需修改) | (1.23) |
| (1.24) | `fourth_order_stencil_definition_1_24` | kernel-verified(语义:需修改) | (1.24) |
| (1.25) | `finite_difference_expansion_1_25` | kernel-verified(语义:需修改) | (1.25) |
| (1.26) | `interpolation_combination_exact_quartic_1_26` | kernel-verified(语义:需修改) | (1.24), (1.25), (1.26) |
| (1.27) | `truncation_error_1_27` | kernel-verified(语义:需修改) | (1.25), (1.27) |
| (1.28) | `general_stencil_definition_1_28` | kernel-verified(语义:需修改) | (1.28) |
| (1.29) | `taylor_general_q_1_29` | kernel+语义通过(语义通过) | (1.29) |
| (1.3) | `scale_ratio_identity_1_3` | kernel+语义通过(语义通过) | (1.3) |
| (1.30) | `second_difference_definition_1_30` | kernel-verified(语义:需修改) | (1.30) |
| (1.31) | `sinusoid_phase_definition_1_31` | kernel-verified(语义:需修改) | (1.31) |
| (1.32) | `sampled_sinusoid_definition_1_32` | kernel-verified(语义:需修改) | (1.32) |
| (1.33) | `aliased_frequency_definition_1_33` | kernel-verified(语义:需修改) | (1.33) |
| (1.34) | `aliasing_identity_1_34` | kernel+语义通过(语义通过) | (1.34) |
| (1.35) | `nyquist_interval_definition_1_35` | kernel+语义通过(语义通过) | (1.35) |
| (1.4) | `sigma_definition_1_4` | kernel-verified(语义:需修改) | (1.4) |
| (1.5) | `scaling_relations_definition_1_5` | kernel-verified(语义:需修改) | (1.5) |
| (1.6) | `scale_length_elimination_1_6` | kernel-verified(语义:需修改) | (1.5), (1.6) |
| (1.7) | `time_derivative_scale_definition_1_7` | kernel-verified(语义:需修改) | (1.7) |
| (1.8) | `second_derivative_scaling_1_8` | kernel-verified(语义:需修改) | (1.8) |
| (1.9) | `time_grid_definition_1_9` | kernel-verified(语义:需修改) | (1.9) |

### 第 2 章(渐进工作区(第 1–6 章),101 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| (2.10) | `absolute_acceleration_vector_2_10` | kernel+语义通过(语义通过) | (2.10) |
| (2.11) | `inertial_equations_definition_2_11` | kernel+语义通过(语义通过) | (2.11) |
| (2.12) | `inertial_solution_definition_2_12` | kernel+语义通过(语义通过) | (2.12) |
| (2.13a) | `inertial_x_2_13a` | kernel-verified(语义:需修改) | (2.13a) |
| (2.13b) | `inertial_y_2_13b` | kernel-verified(语义:需修改) | (2.13b) |
| (2.14) | `inertial_circle_2_14` | kernel-verified(语义:需修改) | (2.14) |
| (2.15) | `pendulum_paraboloid_definition_2_15` | kernel-verified(语义:需修改) | (2.15) |
| (2.16) | `pendulum_equations_2_16` | kernel-verified(语义:需修改) | (2.16) |
| (2.17a) | `pendulum_solution_x_2_17a` | kernel-verified(语义:需修改) | (2.17a) |
| (2.17b) | `pendulum_solution_y_2_17b` | kernel-verified(语义:需修改) | (2.17b) |
| (2.18) | `circular_orbit_2_18` | kernel-verified(语义:需修改) | (2.18) |
| (2.19) | `Omega_tilted_definition_2_19` | kernel+语义通过(语义通过) | (2.19) |
| (2.1a) | `rotating_basis_i_2_1a` | kernel+语义通过(语义通过) | (2.1a) |
| (2.1b) | `rotating_basis_j_2_1b` | kernel+语义通过(语义通过) | (2.1b) |
| (2.20a) | `coriolis_x_component_2_20a` | kernel+语义通过(语义通过) | (2.20a) |
| (2.20b) | `coriolis_y_component_2_20b` | kernel+语义通过(语义通过) | (2.20b) |
| (2.20c) | `coriolis_z_component_2_20c` | kernel+语义通过(语义通过) | (2.20c) |
| (2.21) | `coriolis_parameter_definition_2_21` | kernel+语义通过(语义通过) | (2.21) |
| (2.22) | `inerly_parameter_definition_2_22` | kernel+语义通过(语义通过) | (2.22) |
| (2.23a) | `fplane_zonal_definition_2_23a` | kernel+语义通过(语义通过) | (2.23a) |
| (2.23b) | `fplane_meridional_definition_2_23b` | kernel-verified(语义:需修改) | (2.23b) |
| (2.24a) | `forward_euler_update_u_2_24a` | kernel+语义通过(语义通过) | (2.24a) |
| (2.24b) | `forward_euler_update_v_2_24b` | kernel+语义通过(语义通过) | (2.24b) |
| (2.25) | `forward_euler_first_step_u_2_25` | kernel+语义通过(语义通过) | (2.25) |
| (2.26) | `forward_euler_first_step_v_2_26` | kernel+语义通过(语义通过) | (2.26) |
| (2.27a) | `truncation_balance_27a_definition` | kernel-verified(语义:需修改) | (2.27a) |
| (2.27b) | `truncation_balance_27b_definition` | kernel-verified(语义:需修改) | (2.27b) |
| (2.28a) | `truncation_balance_28a_definition` | kernel-verified(语义:需修改) | (2.28a) |
| (2.28b) | `truncation_balance_28b_definition` | kernel-verified(语义:需修改) | (2.28b) |
| (2.29) | `forward_euler_energy_growth_2_29` | kernel+语义通过(语义通过) | (2.29) |
| (2.2a) | `inertial_basis_I_2_2a` | kernel+语义通过(语义通过) | (2.2a) |
| (2.2b) | `inertial_basis_J_2_2b` | kernel+语义通过(语义通过) | (2.2b) |
| (2.30a) | `backward_euler_u_relation_definition_2_30a` | kernel-verified(语义:需修改) | (2.30a) |
| (2.30b) | `backward_euler_v_relation_definition_2_30b` | kernel-verified(语义:需修改) | (2.30b) |
| (2.31) | `backward_euler_inertial_energy_decay_2_31` | kernel+语义通过(语义通过) | (2.30a), (2.30b), (2.31) |
| (2.32a) | `alpha_scheme_u_relation_definition_2_32a` | kernel-verified(语义:需修改) | (2.32a) |
| (2.32b) | `alpha_scheme_v_relation_definition_2_32b` | kernel-verified(语义:需修改) | (2.32b) |
| (2.33) | `semi_implicit_energy_ratio_2_33` | kernel-verified(语义:需修改) | (2.32a), (2.32b), (2.33) |
| (2.34) | `effective_frequency_definition_2_34` | kernel-verified(语义:需修改) | (2.34) |
| (2.35) | `scalar_implicit_scheme_2_35` | kernel+语义通过(语义通过) | (2.35) |
| (2.36) | `backward_euler_growth_2_36` | kernel-verified(语义:需修改) | (2.36) |
| (2.37) | `implicit_euler_limit_2_37` | kernel-verified(语义:需修改) | (2.37) |
| (2.38) | `stability_definition_2_38` | kernel-verified(语义:需修改) | (2.38) |
| (2.39) | `strict_stability_definition_2_39` | kernel-verified(语义:需修改) | (2.39) |
| (2.3a) | `rotating_position_definition_2_3a` | kernel+语义通过(语义通过) | (2.3a) |
| (2.3b) | `rotating_position_definition_2_3b` | kernel+语义通过(语义通过) | (2.3b) |
| (2.40) | `euler_norm_growth_2_40` | kernel+语义通过(语义通过) | (2.40) |
| (2.42) | `euler_growth_bound_2_42` | kernel+语义通过(语义通过) | (2.42) |
| (2.43) | `general_ode_definition_2_43` | kernel+语义通过(语义通过) | (2.43) |
| (2.44) | `general_forward_euler_definition_2_44` | kernel-verified(语义:需修改) | (2.44) |
| (2.45) | `general_backward_euler_definition_2_45` | kernel-verified(语义:需修改) | (2.45) |
| (2.46) | `general_trapezoid_definition_2_46` | kernel-verified(语义:需修改) | (2.46) |
| (2.47) | `general_theta_scheme_definition_2_47` | kernel-verified(语义:需修改) | (2.47) |
| (2.48) | `integral_form_2_48` | kernel+语义通过(语义通过) | (2.48) |
| (2.49) | `predictor_Q_approximation_2_49` | kernel-verified(语义:需修改) | (2.49) |
| (2.4a) | `rotating_x_derivative_2_4a` | kernel+语义通过(语义通过) | (2.4a) |
| (2.4b) | `rotating_y_derivative_2_4b` | kernel+语义通过(语义通过) | (2.4b) |
| (2.5) | `relative_velocity_component_definition_2_5` | kernel-verified(语义:需修改) | (2.5) |
| (2.50a) | `midpoint_predictor_2_50a` | kernel-verified(语义:需修改) | (2.50a) |
| (2.50b) | `midpoint_corrector_2_50b` | kernel-verified(语义:需修改) | (2.50b) |
| (2.51a) | `midpoint_half_step_2_51a` | kernel-verified(语义:需修改) | (2.51a) |
| (2.51b) | `midpoint_update_2_51b` | kernel+语义通过(语义通过) | (2.51b) |
| (2.52a) | `rk4_stage_a_2_52a` | kernel-verified(语义:需修改) | (2.52a) |
| (2.52b) | `rk4_stage_b_2_52b` | kernel+语义通过(语义通过) | (2.52b) |
| (2.52c) | `rk4_star_2_52c` | kernel-verified(语义:需修改) | (2.52c) |
| (2.52d) | `rk4_update_2_52d` | kernel-verified(语义:需修改) | (2.52d) |
| (2.53) | `leapfrog_scheme_definition_2_53` | kernel+语义通过(语义通过) | (2.53) |
| (2.54) | `adams_bashforth_definition_2_54` | kernel-verified(语义:需修改) | (2.54) |
| (2.6) | `absolute_velocity_components_2_6` | kernel+语义通过(语义通过) | (2.6) |
| (2.7) | `rotating_velocity_definition_2_7` | kernel+语义通过(语义通过) | (2.7) |
| (2.8a) | `second_derivative_x_2_8a` | kernel+语义通过(语义通过) | (2.8a) |
| (2.8b) | `second_derivative_y_2_8b` | kernel+语义通过(语义通过) | (2.8b) |
| (2.9) | `absolute_acceleration_from_relative_2_9` | kernel+语义通过(语义通过) | (2.9) |
| (2.10) | `absolute_acceleration_2_10` | kernel-verified(语义:需修改) | (2.10) |
| (2.11) | `velocity_system_2_11` | kernel+语义通过(语义通过) | (2.11) |
| (2.12) | `inertial_solution_2_11` | kernel+语义通过(语义通过) | (2.11), (2.12) |
| (2.13a) | `trajectory_x_deriv` | kernel-verified(语义:需修改) | (2.12), (2.13a) |
| (2.13b) | `trajectory_y_deriv` | kernel-verified(语义:需修改) | (2.12), (2.13b) |
| (2.14) | `inertial_trajectory_circle` | kernel-verified(语义:需修改) | (2.13a), (2.13b), (2.14) |
| (2.19) | `k3_omega_vec_2_19` | kernel+语义通过(语义通过) | (2.19) |
| (2.1a) | `basis_i_2_1a` | kernel+语义通过(语义通过) | (2.1a) |
| (2.1b) | `basis_j_2_1b` | kernel+语义通过(语义通过) | (2.1b) |
| (2.20a) | `acceleration_component_x_2_20a` | kernel+语义通过(语义通过) | (2.20a) |
| (2.20b) | `acceleration_component_y_2_20b` | kernel+语义通过(语义通过) | (2.20b) |
| (2.20c) | `acceleration_component_z_2_20c` | kernel+语义通过(语义通过) | (2.20c) |
| (2.21) | `k3_f_coriolis_2_21` | kernel+语义通过(语义通过) | (2.21) |
| (2.22) | `k3_f_star_2_22` | kernel+语义通过(语义通过) | (2.22) |
| (2.23a) | `k3_horizontal_momentum_x_2_23a` | kernel+语义通过(语义通过) | (2.23a) |
| (2.23b) | `k3_horizontal_momentum_y_2_23b` | kernel-verified(语义:需修改) | (2.23b) |
| (2.2a) | `inverse_basis_i_2_2a` | kernel+语义通过(语义通过) | (2.2a) |
| (2.2b) | `inverse_basis_j_2_2b` | kernel+语义通过(语义通过) | (2.2b) |
| (2.3a) | `coordinates_2_3` | kernel+语义通过(语义通过) | (2.1a), (2.1b), (2.3a), (2.3b) |
| (2.3b) | `coordinate_y_2_3b` | kernel+语义通过(语义通过) | (2.3b) |
| (2.4a) | `coordinate_x_deriv_2_4a` | kernel+语义通过(语义通过) | (2.4a) |
| (2.4b) | `coordinate_y_deriv_2_4b` | kernel+语义通过(语义通过) | (2.4b) |
| (2.5) | `k2_relative_velocity_2_5` | kernel-verified(语义:需修改) | (2.5) |
| (2.6) | `k2_absolute_velocity_2_6` | kernel-verified(语义:需修改) | (2.6) |
| (2.7) | `k2_velocity_relations_2_7` | kernel+语义通过(语义通过) | (2.7) |
| (2.8a) | `second_deriv_x_2_8a` | kernel+语义通过(语义通过) | (2.8a) |
| (2.8b) | `second_deriv_y_2_8b` | kernel+语义通过(语义通过) | (2.8b) |
| (2.9) | `k2_accel_inversion_2_9` | kernel+语义通过(语义通过) | (2.9) |

### 第 3 章(渐进工作区(第 1–6 章),38 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| (3.1) | `mass_conservation_definition_3_1` | kernel-verified(语义:需修改) | (3.1) |
| (3.10) | `internal_energy_balance_definition_3_10` | kernel+语义通过(语义通过) | (3.10) |
| (3.11) | `temperature_equation_definition_3_11` | kernel-verified(语义:需修改) | (3.11) |
| (3.12) | `temperature_equation_definition_3_12` | kernel-verified(语义:需修改) | (3.12) |
| (3.13) | `potential_temperature_definition_3_13` | kernel-verified(语义:需修改) | (3.13) |
| (3.14) | `potential_temperature_equation_definition_3_14` | kernel-verified(语义:需修改) | (3.14) |
| (3.15) | `adiabatic_potential_temperature_definition_3_15` | kernel+语义通过(语义通过) | (3.15) |
| (3.16) | `salinity_diffusion_definition_3_16` | kernel+语义通过(语义通过) | (3.16) |
| (3.17) | `moisture_diffusion_definition_3_17` | kernel+语义通过(语义通过) | (3.17) |
| (3.18) | `density_perturbation_definition_3_18` | kernel-verified(语义:需修改) | (3.18) |
| (3.19) | `incompressibility_definition_3_19` | kernel-verified(语义:需修改) | (3.19), (3.1) |
| (3.2) | `x_momentum_definition_3_2` | kernel+语义通过(语义通过) | (3.2), (2.20a) |
| (3.20) | `stress_tensor_zz_definition_3_20` | kernel+语义通过(语义通过) | (3.20) |
| (3.21) | `x_momentum_primitive_definition_3_21` | kernel+语义通过(语义通过) | (3.21) |
| (3.22) | `y_momentum_primitive_definition_3_22` | kernel+语义通过(语义通过) | (3.22) |
| (3.23) | `pressure_splitting_definition_3_23` | kernel+语义通过(语义通过) | (3.23) |
| (3.24) | `z_momentum_primitive_definition_3_24` | kernel+语义通过(语义通过) | (3.24) |
| (3.25) | `thermal_diffusivity_definition_3_25` | kernel-verified(语义:需修改) | (3.25) |
| (3.26) | `density_diffusion_definition_3_26` | kernel-verified(语义:需修改) | (3.26) |
| (3.27) | `advection_diffusion_definition_3_27` | kernel+语义通过(语义通过) | (3.27) |
| (3.28) | `conservative_transport_definition_3_28` | kernel-verified(语义:需修改) | (3.28) |
| (3.29) | `divergence_theorem_definition_3_29` | kernel-verified(语义:需修改) | (3.29) |
| (3.3) | `y_momentum_definition_3_3` | kernel+语义通过(语义通过) | (3.3) |
| (3.30) | `integrated_conservation_definition_3_30` | kernel+语义通过(语义通过) | (3.30) |
| (3.31) | `local_conservation_definition_3_31` | kernel+语义通过(语义通过) | (3.31) |
| (3.32) | `advection_diffusion_flux_definition_3_32` | kernel-verified(语义:需修改) | (3.32) |
| (3.33) | `integrated_balance_definition_3_33` | kernel-verified(语义:需修改) | (3.33) |
| (3.34) | `cell_average_definition_3_34` | kernel-verified(语义:需修改) | (3.34) |
| (3.35) | `finite_volume_balance_definition_3_35` | kernel+语义通过(语义通过) | (3.35) |
| (3.36) | `time_averaged_flux_definition_3_36` | kernel-verified(语义:需修改) | (3.36) |
| (3.37) | `finite_volume_discrete_balance_definition_3_37` | kernel-verified(语义:需修改) | (3.37) |
| (3.38) | `domain_integral_balance_definition_3_38` | kernel-verified(语义:需修改) | (3.38) |
| (3.4) | `z_momentum_definition_3_4` | kernel+语义通过(语义通过) | (3.4) |
| (3.5) | `material_derivative_definition_3_5` | kernel-verified(语义:需修改) | (3.5) |
| (3.6) | `equation_of_state_linear_definition_3_6` | kernel-verified(语义:需修改) | (3.6) |
| (3.7) | `ideal_gas_definition_3_7` | kernel-verified(语义:需修改) | (3.7) |
| (3.8) | `moist_ideal_gas_definition_3_8` | kernel-verified(语义:需修改) | (3.8) |
| (3.9) | `specific_humidity_definition_3_9` | kernel-verified(语义:需修改) | (3.9) |

### 第 4 章(渐进工作区(第 1–6 章),60 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| (4.19) | `hydrostatic_boussinesq_definition_4_19` | kernel+语义通过(语义通过) | (4.19), (4.7c), (4.11), (4.12), (4.13), (4.14), (4.15), (4.16), (4.18) |
| (4.20) | `pure_hydrostatic_definition_4_20` | kernel-verified(语义:需修改) | (4.20), (4.19) |
| (4.23) | `temporal_rossby_number_definition_4_23` | kernel+语义通过(语义通过) | (4.23), (4.21c) |
| (4.24) | `rossby_number_definition_4_24` | kernel+语义通过(语义通过) | (4.24), (4.23), (4.12) |
| (4.25) | `ekman_number_definition_4_25` | kernel+语义通过(语义通过) | (4.25) |
| (4.26) | `reynolds_from_rossby_ekman_4_26` | kernel+语义通过(语义通过) | (4.26), (4.24), (4.25) |
| (4.1) | `reynolds_decomposition_definition_4_1` | 未形式化 | (4.1) |
| (4.2) | `reynolds_average_product_identity_4_2` | 未形式化 | (4.2), (4.1) |
| (4.3) | `reynolds_averaged_x_momentum_4_3` | 未形式化 | (4.3), (3.21), (4.1), (4.2) |
| (4.4) | `reynolds_averaged_x_momentum_expanded_4_4` | 未形式化 | (4.4), (4.3), (4.2), (4.1) |
| (4.5) | `reynolds_averaged_y_momentum_4_5` | 未形式化 | (4.5), (3.22) |
| (4.6) | `reynolds_averaged_z_momentum_4_6` | 未形式化 | (4.6), (4.1), (4.2) |
| (4.7a) | `eddy_viscosity_x_momentum_4_7a` | 未形式化 | (4.7a), (4.4) |
| (4.7b) | `eddy_viscosity_y_momentum_4_7b` | 未形式化 | (4.7b), (4.5) |
| (4.7c) | `eddy_viscosity_z_momentum_4_7c` | 未形式化 | (4.7c), (4.6) |
| (4.8) | `density_budget_rhs_4_8` | 未形式化 | (4.8) |
| (4.9) | `incompressible_continuity_4_9` | 未形式化 | (4.9) |
| (4.10) | `smagorinsky_eddy_coefficient_4_10` | 未形式化 | (4.10) |
| (4.11) | `timescale_dominates_rotation_4_11` | 未形式化 | (4.11) |
| (4.12) | `velocity_gradient_scale_rotation_4_12` | 未形式化 | (4.12), (4.11) |
| (4.13) | `shallow_aspect_ratio_4_13` | 未形式化 | (4.13) |
| (4.14) | `vertical_velocity_scale_4_14` | 未形式化 | (4.14), (4.9) |
| (4.15) | `vertical_velocity_much_smaller_4_15` | 未形式化 | (4.15), (4.13), (4.14) |
| (4.16) | `pressure_scale_from_geostrophy_4_16` | 未形式化 | (4.16) |
| (4.17) | `horizontal_momentum_consistency_4_17` | 未形式化 | (4.17), (4.7a), (4.15) |
| (4.18) | `vertical_momentum_consistency_4_18` | 未形式化 | (4.18), (4.17), (4.15) |
| (4.21c) | `recapitulated_momentum_equations_4_21c` | 未形式化 | (4.21c), (4.19) |
| (4.21d) | `recapitulated_continuity_4_21d` | 未形式化 | (4.21d), (4.9) |
| (4.21e) | `recapitulated_density_equation_4_21e` | 未形式化 | (4.21e), (4.8), (4.21d) |
| (4.22a) | `x_momentum_flux_rhs_4_22a` | 未形式化 | (4.22a), (4.21c), (4.21d) |
| (4.22b) | `y_momentum_flux_rhs_4_22b` | 未形式化 | (4.22b), (4.21c), (4.21d) |
| (4.22c) | `density_flux_rhs_4_22c` | 未形式化 | (4.22c), (4.21e), (4.21d), (4.8) |
| (4.27) | `richardson_number_definition_4_27` | 未形式化 | (4.27), (4.19), (4.21c) |
| (4.28) | `bottom_kinematic_condition_4_28` | 未形式化 | (4.28) |
| (4.29) | `bottom_material_condition_4_29` | 未形式化 | (4.29), (4.28) |
| (4.30) | `free_surface_material_condition_4_30` | 未形式化 | (4.30) |
| (4.31) | `free_surface_kinematic_condition_4_31` | 未形式化 | (4.31), (4.30) |
| (4.32) | `air_sea_pressure_continuity_4_32` | 未形式化 | (4.32) |
| (4.33) | `sea_surface_pressure_elevation_4_33` | 未形式化 | (4.33), (4.32), (4.19) |
| (4.34) | `surface_wind_stress_boundary_4_34` | 未形式化 | (4.34), (4.7a), (4.7b) |
| (4.35) | `bulk_wind_stress_drag_4_35` | 未形式化 | (4.35) |
| (4.36) | `surface_heat_flux_boundary_4_36` | 未形式化 | (4.36) |
| (4.37) | `density_temperature_salinity_flux_relation_4_37` | 未形式化 | (4.37) |
| (4.38) | `boundary_point_temperature_4_38` | 未形式化 | (4.38) |
| (4.39) | `boundary_derivative_approximation_4_39` | 未形式化 | (4.39) |
| (4.40) | `boundary_flux_gradient_relation_4_40` | 未形式化 | (4.40), (4.39) |
| (4.41) | `boundary_half_point_average_4_41` | 未形式化 | (4.41) |
| (4.42) | `boundary_heat_flux_balance_4_42` | 未形式化 | (4.42), (4.39), (4.41) |
| (4.43) | `solved_boundary_node_temperature_4_43` | 未形式化 | (4.43), (4.42) |
| (4.44) | `interior_derivative_approximation_4_44` | 未形式化 | (4.44) |
| (4.45) | `fourth_order_derivative_stencil_4_45` | 未形式化 | (4.45) |
| (4.46) | `discretization_error_definition_4_46` | 未形式化 | (4.46) |
| (4.47) | `inertial_error_first_order_estimate_4_47` | 未形式化 | (4.47), (4.46) |
| (4.48) | `leading_error_ansatz_4_48` | 未形式化 | (4.48), (4.46) |
| (4.49) | `two_step_error_differences_4_49` | 未形式化 | (4.49), (4.48) |
| (4.50) | `error_coefficient_estimate_4_50` | 未形式化 | (4.50), (4.48), (4.49) |
| (4.51) | `discretization_error_estimate_4_51` | 未形式化 | (4.51), (4.48), (4.49) |
| (4.52) | `richardson_extrapolated_solution_4_52` | 未形式化 | (4.52), (4.48), (4.49), (4.50), (4.51) |
| (4.53) | `richardson_extrapolation_remainder_4_53` | 未形式化 | (4.53), (4.48), (4.49), (4.50), (4.51), (4.52) |
| (4.54) | `convergence_order_estimate_4_54` | 未形式化 | (4.54), (4.48), (4.49) |

### 第 5 章(渐进工作区(第 1–6 章),12 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| (5.13a) | `fickian_flux_definition_5_13a` | kernel+语义通过(语义通过) | (5.13a) |
| (5.14) | `local_tracer_conservation_definition_5_14` | kernel-verified(语义:需修改) | (5.14) |
| (5.19) | `diffusion_solution_satisfies_5_16` | kernel-verified(语义:需修改) | (5.16), (5.18), (5.19) |
| (5.20) | `diffusion_grid_definition_5_20` | kernel-verified(语义:需修改) | (5.20) |
| (5.24) | `decay_factor_satisfies_5_23` | kernel-verified(语义:需修改) | (5.24) |
| (5.26) | `diffusion_number_definition_5_26` | kernel+语义通过(语义通过) | (5.26) |
| (5.27) | `ftcs_update_definition_5_27` | kernel-verified(语义:需修改) | (5.27) |
| (5.34) | `amplification_factor_5_34` | kernel-verified(语义:需修改) | (5.34) |
| (5.35) | `explicit_scheme_stability_5_35` | kernel-verified(语义:需修改) | (5.35) |
| (5.36) | `continuous_decay_rate_5_36` | kernel-verified(语义:需修改) | (5.36) |
| (5.42) | `implicit_scheme_damping_5_42` | kernel-verified(语义:需修改) | (5.42) |
| (5.7) | `turbulent_wavenumber_definition_5_7` | kernel-verified(语义:需修改) | (5.7) |

### 第 6 章(渐进工作区(第 1–6 章),7 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| (6.10) | `pure_advection_definition_6_10` | kernel-verified(语义:需修改) | (6.10) |
| (6.11) | `translation_solution_satisfies_6_10` | kernel-verified(语义:需修改) | (6.11) |
| (6.13) | `centered_flux_definition_6_13` | kernel+语义通过(语义通过) | (6.13) |
| (6.22) | `courant_number_definition_6_22` | kernel+语义通过(语义通过) | (6.22) |
| (6.27) | `leapfrog_dispersion_complex_6_27` | kernel+语义通过(语义通过) | (6.21), (6.27) |
| (6.29) | `exact_dispersion_discrete_6_29` | kernel+语义通过(语义通过) | (6.22), (6.29) |
| (6.33) | `upwind_update_definition_6_33` | kernel+语义通过(语义通过) | (6.33) |

### 第 15 章(默认工作区(第 15–16 章及第 2/3 章节样本),85 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| (15.1) | `alongshore_balance_definition_15_1` | kernel+语义通过(语义通过) | (15.1) |
| (15.10) | `final_pv_balance_definition_15_10` | kernel-verified(语义:需修改) | (15.10) |
| (15.11) | `final_geostrophic_balance_definition_15_11` | kernel+语义通过(语义通过) | (15.11) |
| (15.12) | `depth_profile_satisfies_adjustment_ode_12` | kernel-verified(语义:需修改) | (15.10), (15.11), (15.12) |
| (15.13) | `velocity_profile_from_geostrophic_15_13` | kernel-verified(语义:需修改) | (15.11), (15.12), (15.14), (15.13) |
| (15.14) | `deformation_radius_definition_15_14` | kernel+语义通过(语义通过) | (15.14) |
| (15.15) | `mass_conservation_definition_15_15` | kernel-verified(语义:需修改) | (15.15) |
| (15.16) | `front_displacement_deformation_radius_15_16` | kernel-verified(语义:需修改) | (15.16) |
| (15.17) | `initial_potential_energy_definition_15_17` | kernel-verified(语义:需修改) | (15.17) |
| (15.18) | `final_kinetic_energy_definition_15_18` | kernel-verified(语义:需修改) | (15.18) |
| (15.19) | `final_potential_energy_definition_15_19` | kernel-verified(语义:需修改) | (15.19) |
| (15.2) | `hydrostatic_balance_definition_15_2` | kernel-verified(语义:需修改) | (15.2) |
| (15.22) | `total_energy_definition_15_22` | kernel-verified(语义:需修改) | (15.22) |
| (15.23) | `potential_vorticity_rearranged_15_23` | kernel-verified(语义:需修改) | (15.10), (15.23) |
| (15.26) | `stationarity_delta_h_definition_15_26` | kernel+语义通过(语义通过) | (15.26) |
| (15.27) | `stationarity_delta_u_definition_15_27` | kernel+语义通过(语义通过) | (15.27) |
| (15.28) | `stationarity_delta_v_definition_15_28` | kernel-verified(语义:需修改) | (15.28) |
| (15.29) | `stationarity_lambda_15_29` | kernel+语义通过(语义通过) | (15.23), (15.29) |
| (15.3) | `thermal_wind_15_3` | kernel+语义通过(语义通过) | (15.1), (15.2), (15.3) |
| (15.30a) | `zonal_momentum_reused_15_30a` | kernel+语义通过(语义通过) | (15.30a) |
| (15.30b) | `forced_alongshore_momentum_definition_15_30b` | kernel-verified(语义:需修改) | (15.30b) |
| (15.30c) | `continuity_reused_15_30c` | kernel+语义通过(语义通过) | (15.30c) |
| (15.31) | `linearized_cross_shelf_balance_definition_15_31` | kernel+语义通过(语义通过) | (15.31) |
| (15.32) | `linearized_alongshore_momentum_definition_15_32` | kernel-verified(语义:需修改) | (15.32) |
| (15.33) | `linearized_continuity_definition_15_33` | kernel-verified(语义:需修改) | (15.33) |
| (15.34) | `forced_cross_shelf_velocity_definition_15_34` | kernel-verified(语义:需修改) | (15.34) |
| (15.35) | `forced_alongshore_velocity_definition_15_35` | kernel-verified(语义:需修改) | (15.35) |
| (15.36) | `forced_interface_displacement_definition_15_36` | kernel+语义通过(语义通过) | (15.36) |
| (15.37) | `R_omega_definition_15_37` | kernel+语义通过(语义通过) | (15.37) |
| (15.38) | `ekman_transport_velocities_15_38` | kernel-verified(语义:需修改) | (15.38) |
| (15.39) | `total_momentum_derivative_15_39` | kernel-verified(语义:需修改) | (15.30b), (15.39) |
| (15.4) | `thermal_wind_y_15_4` | kernel+语义通过(语义通过) | (15.1), (15.2), (15.4) |
| (15.40) | `impulse_endpoint_definition_15_40` | kernel-verified(语义:需修改) | (15.40) |
| (15.41) | `wind_impulse_approximation_15_41` | kernel-verified(语义:需修改) | (15.41) |
| (15.42) | `impulse_relation_15_42` | kernel-verified(语义:需修改) | (15.40), (15.42) |
| (15.43) | `potential_vorticity_divided_15_43` | kernel-verified(语义:需修改) | (15.23), (15.43) |
| (15.44) | `post_event_depth_profile_15_44` | kernel-verified(语义:需修改) | (15.44) |
| (15.45) | `postevent_velocity_from_depth_15_45` | kernel-verified(语义:需修改) | (15.44), (15.11), (15.45) |
| (15.46) | `displacement_relation_15_46` | kernel+语义通过(语义通过) | (15.46) |
| (15.47) | `ekman_transport_15_47` | kernel+语义通过(语义通过) | (15.30b), (15.47) |
| (15.48) | `ekman_displacement_15_48` | kernel+语义通过(语义通过) | (15.48) |
| (15.5) | `margules_relation_15_5` | kernel-verified(语义:需修改) | (15.3), (15.5) |
| (15.50) | `grid_label_and_coordinate_map_15_50` | kernel+语义通过(语义通过) | (15.50) |
| (15.52) | `absolute_gradient_stationarity_definition_15_52` | kernel-verified(语义:需修改) | (15.52) |
| (15.53) | `continuous_equidistribution_balance_definition_15_53` | kernel-verified(语义:需修改) | (15.53) |
| (15.54) | `discrete_equidistribution_balance_definition_15_54` | kernel-verified(语义:需修改) | (15.54) |
| (15.55) | `moving_mesh_update_expression_15_55` | kernel-verified(语义:需修改) | (15.55) |
| (15.56) | `continuous_moving_mesh_equation_definition_15_56` | kernel-verified(语义:需修改) | (15.56) |
| (15.57) | `alpha_definition_15_57` | kernel+语义通过(语义通过) | (15.57) |
| (15.58) | `moving_mesh_update_definition_15_58` | kernel+语义通过(语义通过) | (15.58) |
| (15.59) | `weighted_moving_mesh_update_expression_15_59` | kernel-verified(语义:需修改) | (15.59) |
| (15.6) | `reduced_gravity_u_15_6` | kernel+语义通过(语义通过) | (15.6) |
| (15.60) | `effective_gradient_definition_15_60` | kernel+语义通过(语义通过) | (15.60) |
| (15.61) | `advection_diffusion_definition_15_61` | kernel-verified(语义:需修改) | (15.61) |
| (15.62) | `moving_coordinate_inverse_derivatives_15_62` | kernel-verified(语义:需修改) | (15.62) |
| (15.63) | `moving_coordinate_advection_diffusion_definition_15_63` | kernel-verified(语义:需修改) | (15.63) |
| (15.64) | `moving_coordinate_conservation_definition_15_64` | kernel-verified(语义:需修改) | (15.64) |
| (15.65) | `integral_conservation_definition_15_65` | kernel-verified(语义:需修改) | (15.65) |
| (15.66) | `moving_boundary_integral_balance_definition_15_66` | kernel-verified(语义:需修改) | (15.66) |
| (15.67) | `moving_mesh_flux_definition_15_67` | kernel+语义通过(语义通过) | (15.67) |
| (15.68) | `moving_boundary_hat_flux_balance_definition_15_68` | kernel-verified(语义:需修改) | (15.68) |
| (15.69) | `moving_cell_conservation_balance_15_69` | kernel-verified(语义:需修改) | (15.69) |
| (15.7) | `reduced_gravity_v_15_7` | kernel+语义通过(语义通过) | (15.7) |
| (15.70) | `total_variation_definition_15_70` | kernel-verified(语义:需修改) | (15.70) |
| (15.71) | `total_variation_diminishing_definition_15_71` | kernel+语义通过(语义通过) | (15.70), (15.71) |
| (15.72) | `upwind_update_definition_15_72` | kernel+语义通过(语义通过) | (15.72) |
| (15.73) | `coefficient_constraints_definition_15_73` | kernel+语义通过(语义通过) | (15.73) |
| (15.74) | `flux_update_definition_15_74` | kernel+语义通过(语义通过) | (15.74) |
| (15.75) | `weighted_interface_flux_definition_15_75` | kernel+语义通过(语义通过) | (15.75) |
| (15.76) | `expanded_two_sided_update_15_76` | kernel-verified(语义:需修改) | (15.76) |
| (15.77) | `one_sided_upwind_update_definition_15_77` | kernel+语义通过(语义通过) | (15.77) |
| (15.78) | `limited_interface_coefficient_definition_15_78` | kernel+语义通过(语义通过) | (15.78) |
| (15.79) | `gradient_ratio_definition_15_79` | kernel+语义通过(语义通过) | (15.79) |
| (15.8) | `continuity_balance_definition_15_8` | kernel-verified(语义:需修改) | (15.8) |
| (15.80) | `a78_equals_tvd_expression_15_80` | kernel-verified(语义:需修改) | (15.78), (15.79), (15.80) |
| (15.81) | `tvd_lower_coefficient_bound_15_81` | kernel-verified(语义:需修改) | (15.80), (15.81) |
| (15.82) | `tvd_upper_coefficient_bound_15_82` | kernel-verified(语义:需修改) | (15.80), (15.82) |
| (15.83) | `uniform_limiter_bounds_sufficient_15_83` | kernel-verified(语义:需修改) | (15.80), (15.83) |
| (15.84) | `final_tvd_limiter_bounds_15_84` | kernel+语义通过(语义通过) | (15.83), (15.84) |
| (15.9) | `potential_vorticity_definition_15_9` | kernel+语义通过(语义通过) | (15.9) |
| (15.20) | `potential_energy_release_definition_15_20` | kernel-verified(语义:需修改) | (15.20) |
| (15.21) | `kinetic_energy_production_definition_15_21` | kernel-verified(语义:需修改) | (15.21) |
| (15.25) | `variational_stationarity_definition_15_25` | kernel-verified(语义:需修改) | (15.25) |
| (15.49) | `grid_variation_uniformity_definition_15_49` | kernel-verified(语义:需修改) | (15.49) |
| (15.51) | `coordinate_gradient_uniformity_definition_15_51` | kernel-verified(语义:需修改) | (15.51) |

### 第 16 章(默认工作区(第 15–16 章及第 2/3 章节样本),3 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| (16.1) | `temporal_rossby_16_1` | kernel+语义通过(语义通过) | (16.1) |
| (16.2) | `rossby_number_16_2` | kernel+语义通过(语义通过) | (16.2) |
| (16.3) | `ekman_number_16_3` | kernel+语义通过(语义通过) | (16.3) |

### 第  章(渐进工作区(第 1–6 章),55 个节点)

| 公式 | Lean 定理 | 状态 | 使用的前提公式 |
|---|---|---|---|
| () | `atmosphere_velocity_scale_example` | unknown | — |
| () | `zero_order_coefficient_condition_1_25` | unknown | — |
| () | `first_derivative_coefficient_condition_1_25` | unknown | — |
| () | `second_derivative_coefficient_condition_1_25` | unknown | — |
| () | `third_derivative_coefficient_condition_1_25` | unknown | — |
| () | `fourth_derivative_coefficient_condition_1_25` | unknown | — |
| () | `fourth_order_coefficient_solution_1_25` | unknown | (1.25) |
| () | `absolute_velocity_definition_2_10` | unknown | — |
| () | `relative_acceleration_component_definition_2_8` | unknown | — |
| () | `absolute_acceleration_components_definition_2_8` | unknown | — |
| () | `condensed_relative_acceleration_definition_2_8` | unknown | — |
| () | `Omega_vector_definition_2_19` | unknown | — |
| () | `velocity_vector_transform_2_7` | unknown | — |
| () | `rotating_derivative_operator_definition` | unknown | — |
| () | `coriolis_vector_definition_2_20` | unknown | — |
| () | `forward_euler_scheme_definition_2_23` | unknown | — |
| () | `taylor_second_order_definition_047` | unknown | — |
| () | `oscillatory_solution_u_59` | unknown | — |
| () | `oscillatory_solution_v_60` | unknown | — |
| () | `effective_frequency_asymptotic_062` | unknown | — |
| () | `rk4_update_first_half_084` | unknown | — |
| () | `specific_internal_energy_definition_e11` | unknown | — |
| () | `heat_flux_definition_Q12` | unknown | — |
| () | `laplacian_definition_013` | unknown | — |
| () | `work_definition_014` | unknown | — |
| () | `boussinesq_continuity_definition_023` | unknown | — |
| () | `stress_tensor_xx_xy_xz_definition_025` | unknown | — |
| () | `stress_tensor_yy_yz_definition_026` | unknown | — |
| () | `heat_equation_definition_032` | unknown | — |
| () | `finite_volume_balance_definition_044` | unknown | — |
| () | `finite_volume_cell_updates_definition_047` | unknown | — |
| () | `reynolds_stress_flux_terms_005` | unknown | — |
| () | `density_budget_lhs_011` | unknown | — |
| () | `aspect_ratio_scale_terms_018` | unknown | — |
| () | `horizontal_momentum_scale_terms_021` | unknown | — |
| () | `vertical_momentum_scale_terms_024` | unknown | — |
| () | `vertical_pressure_scale_relation_025` | unknown | — |
| () | `x_momentum_flux_lhs_032` | unknown | — |
| () | `y_momentum_flux_lhs_034` | unknown | — |
| () | `density_flux_lhs_036` | unknown | — |
| () | `dimensionless_horizontal_ratios_038` | unknown | — |
| () | `dimensionless_ratios_039` | unknown | — |
| () | `pressure_buoyancy_scale_terms_044` | unknown | — |
| () | `richardson_number_normalization_chain_045` | unknown | — |
| () | `inertial_oscillation_error_equation_u_066` | unknown | — |
| () | `inertial_oscillation_error_equation_v_067` | unknown | — |
| () | `error_coefficient_negative_076` | unknown | — |
| () | `absolute_velocity_inertial_definition_2` | unknown | — |
| () | `relative_acceleration_chain_2` | unknown | — |
| () | `absolute_acceleration_chain_2` | unknown | — |
| () | `relative_acceleration_conversion_2` | unknown | — |
| () | `k3_omega_k_vec_eq` | unknown | — |
| () | `absolute_velocity_3d_2_19` | unknown | — |
| () | `rotating_derivative_OmegaVec_apply` | unknown | — |
| () | `k3_eq029_eq_deriv_plus_two_cross` | unknown | — |

## 反向索引:哪些公式被哪些 Lean 节点引用

| 被引用的公式 | 引用它的 Lean 节点 |
|---|---|
| (1.1) | (1.1) |
| (1.2) | (1.2) |
| (1.3) | (1.3) |
| (1.4) | (1.4) |
| (1.5) | (1.5), (1.6) |
| (1.6) | (1.6) |
| (1.7) | (1.7) |
| (1.8) | (1.8) |
| (1.9) | (1.9) |
| (2.5) | (2.5), (2.5) |
| (2.6) | (2.6), (2.6) |
| (2.7) | (2.7), (2.7) |
| (2.9) | (2.9), (2.9) |
| (3.1) | (3.1), (3.19) |
| (3.2) | (3.2) |
| (3.3) | (3.3) |
| (3.4) | (3.4) |
| (3.5) | (3.5) |
| (3.6) | (3.6) |
| (3.7) | (3.7) |
| (3.8) | (3.8) |
| (3.9) | (3.9) |
| (4.1) | (4.1), (4.2), (4.3), (4.4), (4.6) |
| (4.2) | (4.2), (4.3), (4.4), (4.6) |
| (4.3) | (4.3), (4.4) |
| (4.4) | (4.4), (4.7a) |
| (4.5) | (4.5), (4.7b) |
| (4.6) | (4.6), (4.7c) |
| (4.8) | (4.8), (4.21e), (4.22c) |
| (4.9) | (4.9), (4.14), (4.21d) |
| (5.7) | (5.7) |
| (1.10) | (1.10) |
| (1.11) | (1.11) |
| (1.12) | (1.12) |
| (1.13) | (1.13) |
| (1.14) | (1.14) |
| (1.15) | (1.15) |
| (1.16) | (1.16) |
| (1.17) | (1.17) |
| (1.18) | (1.18) |
| (1.19) | (1.19) |
| (1.20) | (1.20) |
| (1.21) | (1.21) |
| (1.22) | (1.22) |
| (1.23) | (1.23) |
| (1.24) | (1.24), (1.26) |
| (1.25) | (1.25), (1.26), (1.27), () |
| (1.26) | (1.26) |
| (1.27) | (1.27) |
| (1.28) | (1.28) |
| (1.29) | (1.29) |
| (1.30) | (1.30) |
| (1.31) | (1.31) |
| (1.32) | (1.32) |
| (1.33) | (1.33) |
| (1.34) | (1.34) |
| (1.35) | (1.35) |
| (15.1) | (15.1), (15.3), (15.4) |
| (15.2) | (15.2), (15.3), (15.4) |
| (15.3) | (15.3), (15.5) |
| (15.4) | (15.4) |
| (15.5) | (15.5) |
| (15.6) | (15.6) |
| (15.7) | (15.7) |
| (15.8) | (15.8) |
| (15.9) | (15.9) |
| (16.1) | (16.1) |
| (16.2) | (16.2) |
| (16.3) | (16.3) |
| (2.10) | (2.10), (2.10) |
| (2.11) | (2.11), (2.11), (2.12) |
| (2.12) | (2.12), (2.12), (2.13a), (2.13b) |
| (2.14) | (2.14), (2.14) |
| (2.15) | (2.15) |
| (2.16) | (2.16) |
| (2.18) | (2.18) |
| (2.19) | (2.19), (2.19) |
| (2.1a) | (2.1a), (2.1a), (2.3a) |
| (2.1b) | (2.1b), (2.1b), (2.3a) |
| (2.21) | (2.21), (2.21) |
| (2.22) | (2.22), (2.22) |
| (2.25) | (2.25) |
| (2.26) | (2.26) |
| (2.29) | (2.29) |
| (2.2a) | (2.2a), (2.2a) |
| (2.2b) | (2.2b), (2.2b) |
| (2.31) | (2.31) |
| (2.33) | (2.33) |
| (2.34) | (2.34) |
| (2.35) | (2.35) |
| (2.36) | (2.36) |
| (2.37) | (2.37) |
| (2.38) | (2.38) |
| (2.39) | (2.39) |
| (2.3a) | (2.3a), (2.3a) |
| (2.3b) | (2.3b), (2.3a), (2.3b) |
| (2.40) | (2.40) |
| (2.42) | (2.42) |
| (2.43) | (2.43) |
| (2.44) | (2.44) |
| (2.45) | (2.45) |
| (2.46) | (2.46) |
| (2.47) | (2.47) |
| (2.48) | (2.48) |
| (2.49) | (2.49) |
| (2.4a) | (2.4a), (2.4a) |
| (2.4b) | (2.4b), (2.4b) |
| (2.53) | (2.53) |
| (2.54) | (2.54) |
| (2.8a) | (2.8a), (2.8a) |
| (2.8b) | (2.8b), (2.8b) |
| (3.10) | (3.10) |
| (3.11) | (3.11) |
| (3.12) | (3.12) |
| (3.13) | (3.13) |
| (3.14) | (3.14) |
| (3.15) | (3.15) |
| (3.16) | (3.16) |
| (3.17) | (3.17) |
| (3.18) | (3.18) |
| (3.19) | (3.19) |
| (3.20) | (3.20) |
| (3.21) | (3.21), (4.3) |
| (3.22) | (3.22), (4.5) |
| (3.23) | (3.23) |
| (3.24) | (3.24) |
| (3.25) | (3.25) |
| (3.26) | (3.26) |
| (3.27) | (3.27) |
| (3.28) | (3.28) |
| (3.29) | (3.29) |
| (3.30) | (3.30) |
| (3.31) | (3.31) |
| (3.32) | (3.32) |
| (3.33) | (3.33) |
| (3.34) | (3.34) |
| (3.35) | (3.35) |
| (3.36) | (3.36) |
| (3.37) | (3.37) |
| (3.38) | (3.38) |
| (4.10) | (4.10) |
| (4.11) | (4.19), (4.11), (4.12) |
| (4.12) | (4.19), (4.24), (4.12) |
| (4.13) | (4.19), (4.13), (4.15) |
| (4.14) | (4.19), (4.14), (4.15) |
| (4.15) | (4.19), (4.15), (4.17), (4.18) |
| (4.16) | (4.19), (4.16) |
| (4.17) | (4.17), (4.18) |
| (4.18) | (4.19), (4.18) |
| (4.19) | (4.19), (4.20), (4.21c), (4.27), (4.33) |
| (4.20) | (4.20) |
| (4.23) | (4.23), (4.24) |
| (4.24) | (4.24), (4.26) |
| (4.25) | (4.25), (4.26) |
| (4.26) | (4.26) |
| (4.27) | (4.27) |
| (4.28) | (4.28), (4.29) |
| (4.29) | (4.29) |
| (4.30) | (4.30), (4.31) |
| (4.31) | (4.31) |
| (4.32) | (4.32), (4.33) |
| (4.33) | (4.33) |
| (4.34) | (4.34) |
| (4.35) | (4.35) |
| (4.36) | (4.36) |
| (4.37) | (4.37) |
| (4.38) | (4.38) |
| (4.39) | (4.39), (4.40), (4.42) |
| (4.40) | (4.40) |
| (4.41) | (4.41), (4.42) |
| (4.42) | (4.42), (4.43) |
| (4.43) | (4.43) |
| (4.44) | (4.44) |
| (4.45) | (4.45) |
| (4.46) | (4.46), (4.47), (4.48) |
| (4.47) | (4.47) |
| (4.48) | (4.48), (4.49), (4.50), (4.51), (4.52), (4.53), (4.54) |
| (4.49) | (4.49), (4.50), (4.51), (4.52), (4.53), (4.54) |
| (4.50) | (4.50), (4.52), (4.53) |
| (4.51) | (4.51), (4.52), (4.53) |
| (4.52) | (4.52), (4.53) |
| (4.53) | (4.53) |
| (4.54) | (4.54) |
| (4.7a) | (4.7a), (4.17), (4.34) |
| (4.7b) | (4.7b), (4.34) |
| (4.7c) | (4.19), (4.7c) |
| (5.14) | (5.14) |
| (5.16) | (5.19) |
| (5.18) | (5.19) |
| (5.19) | (5.19) |
| (5.20) | (5.20) |
| (5.24) | (5.24) |
| (5.26) | (5.26) |
| (5.27) | (5.27) |
| (5.34) | (5.34) |
| (5.35) | (5.35) |
| (5.36) | (5.36) |
| (5.42) | (5.42) |
| (6.10) | (6.10) |
| (6.11) | (6.11) |
| (6.13) | (6.13) |
| (6.21) | (6.27) |
| (6.22) | (6.22), (6.29) |
| (6.27) | (6.27) |
| (6.29) | (6.29) |
| (6.33) | (6.33) |
| (15.10) | (15.10), (15.12), (15.23) |
| (15.11) | (15.11), (15.12), (15.13), (15.45) |
| (15.12) | (15.12), (15.13) |
| (15.13) | (15.13) |
| (15.14) | (15.13), (15.14) |
| (15.15) | (15.15) |
| (15.16) | (15.16) |
| (15.17) | (15.17) |
| (15.18) | (15.18) |
| (15.19) | (15.19) |
| (15.20) | (15.20) |
| (15.21) | (15.21) |
| (15.22) | (15.22) |
| (15.23) | (15.23), (15.29), (15.43) |
| (15.25) | (15.25) |
| (15.26) | (15.26) |
| (15.27) | (15.27) |
| (15.28) | (15.28) |
| (15.29) | (15.29) |
| (15.31) | (15.31) |
| (15.32) | (15.32) |
| (15.33) | (15.33) |
| (15.34) | (15.34) |
| (15.35) | (15.35) |
| (15.36) | (15.36) |
| (15.37) | (15.37) |
| (15.38) | (15.38) |
| (15.39) | (15.39) |
| (15.40) | (15.40), (15.42) |
| (15.41) | (15.41) |
| (15.42) | (15.42) |
| (15.43) | (15.43) |
| (15.44) | (15.44), (15.45) |
| (15.45) | (15.45) |
| (15.46) | (15.46) |
| (15.47) | (15.47) |
| (15.48) | (15.48) |
| (15.49) | (15.49) |
| (15.50) | (15.50) |
| (15.51) | (15.51) |
| (15.52) | (15.52) |
| (15.53) | (15.53) |
| (15.54) | (15.54) |
| (15.55) | (15.55) |
| (15.56) | (15.56) |
| (15.57) | (15.57) |
| (15.58) | (15.58) |
| (15.59) | (15.59) |
| (15.60) | (15.60) |
| (15.61) | (15.61) |
| (15.62) | (15.62) |
| (15.63) | (15.63) |
| (15.64) | (15.64) |
| (15.65) | (15.65) |
| (15.66) | (15.66) |
| (15.67) | (15.67) |
| (15.68) | (15.68) |
| (15.69) | (15.69) |
| (15.70) | (15.70), (15.71) |
| (15.71) | (15.71) |
| (15.72) | (15.72) |
| (15.73) | (15.73) |
| (15.74) | (15.74) |
| (15.75) | (15.75) |
| (15.76) | (15.76) |
| (15.77) | (15.77) |
| (15.78) | (15.78), (15.80) |
| (15.79) | (15.79), (15.80) |
| (15.80) | (15.80), (15.81), (15.82), (15.83) |
| (15.81) | (15.81) |
| (15.82) | (15.82) |
| (15.83) | (15.83), (15.84) |
| (15.84) | (15.84) |
| (2.13a) | (2.13a), (2.13a), (2.14) |
| (2.13b) | (2.13b), (2.13b), (2.14) |
| (2.17a) | (2.17a) |
| (2.17b) | (2.17b) |
| (2.20a) | (2.20a), (3.2), (2.20a) |
| (2.20b) | (2.20b), (2.20b) |
| (2.20c) | (2.20c), (2.20c) |
| (2.23a) | (2.23a), (2.23a) |
| (2.23b) | (2.23b), (2.23b) |
| (2.24a) | (2.24a) |
| (2.24b) | (2.24b) |
| (2.27a) | (2.27a) |
| (2.27b) | (2.27b) |
| (2.28a) | (2.28a) |
| (2.28b) | (2.28b) |
| (2.30a) | (2.30a), (2.31) |
| (2.30b) | (2.30b), (2.31) |
| (2.32a) | (2.32a), (2.33) |
| (2.32b) | (2.32b), (2.33) |
| (2.50a) | (2.50a) |
| (2.50b) | (2.50b) |
| (2.51a) | (2.51a) |
| (2.51b) | (2.51b) |
| (2.52a) | (2.52a) |
| (2.52b) | (2.52b) |
| (2.52c) | (2.52c) |
| (2.52d) | (2.52d) |
| (4.21c) | (4.23), (4.21c), (4.22a), (4.22b), (4.27) |
| (4.21d) | (4.21d), (4.21e), (4.22a), (4.22b), (4.22c) |
| (4.21e) | (4.21e), (4.22c) |
| (4.22a) | (4.22a) |
| (4.22b) | (4.22b) |
| (4.22c) | (4.22c) |
| (5.13a) | (5.13a) |
| (15.30a) | (15.30a) |
| (15.30b) | (15.30b), (15.39), (15.47) |
| (15.30c) | (15.30c) |

## 全部假设账本(按节点)

| 公式 | 假设键 | 类别 | 来源 | 自然语言陈述 |
|---|---|---|---|---|
| (1.1) | `nonzero_revolution_time_1_1` | 数学条件 | 形式化引入 | Trev != 0 |
| (1.11) | `nonzero_time_step_1_11` | 数学条件 | 形式化引入 | dt != 0 |
| (1.17) | `nonzero_dz_1_17` | 数学条件 | 形式化引入 | Δz != 0 |
| (1.17) | `nonzero_dx_1_17` | 数学条件 | 形式化引入 | Δx != 0 |
| (1.18) | `nonzero_dt_1_18` | 数学条件 | 形式化引入 | Δt != 0 |
| (1.2) | `nonzero_rotation_rate_1_2` | 数学条件 | 形式化引入 | Omega != 0 |
| (1.2) | `nonzero_time_scale_1_2` | 数学条件 | 形式化引入 | T != 0 |
| (1.23) | `nonzero_period_1_23` | 数学条件 | 形式化引入 | T != 0 |
| (1.26) | `nonzero_time_step_1_26` | 数学条件 | 形式化引入 | dt != 0 |
| (1.27) | `nonzero_dt_1_27` | 数学条件 | 形式化引入 | Δt ≠ 0 |
| (1.3) | `first_equality_1_3` | 原文前提 | 原文 | eps = (2π/Ω)/(L/U) |
| (1.3) | `nonzero_rotation_rate_1_3` | 数学条件 | 形式化引入 | Omega != 0 |
| (1.3) | `nonzero_length_scale_1_3` | 数学条件 | 形式化引入 | L != 0 |
| (1.3) | `nonzero_speed_scale_1_3` | 数学条件 | 形式化引入 | U != 0 |
| (1.33) | `nonzero_time_step_1_33` | 数学条件 | 形式化引入 | dt != 0 |
| (1.34) | `nonzero_time_step_1_34` | 数学条件 | 形式化引入 | dt != 0 |
| (1.34) | `aliased_frequency_def_1_34` | 原文前提 | 原文 | ω̃ = ω + 2π/Δt |
| (1.35) | `positive_time_step_1_35` | 数学条件 | 形式化引入 | dt > 0 |
| (2.13a) | `nonzero_coriolis_2_13a` | 原文前提 | 原文 | f != 0 |
| (2.13b) | `nonzero_coriolis_2_13b` | 原文前提 | 原文 | f != 0 |
| (2.16) | `nonzero_g_2_16` | 数学条件 | 形式化引入 | g ≠ 0 |
| (2.17a) | `nonzero_Omega_2_17a` | 数学条件 | 形式化引入 | Ω ≠ 0 |
| (2.17b) | `nonzero_Omega_2_17b` | 数学条件 | 形式化引入 | Ω ≠ 0 |
| (2.18) | `nonzero_Omega_2_18` | 数学条件 | 形式化引入 | Ω ≠ 0 |
| (2.31) | `nonzero_backward_denominator_2_31` | 数学条件 | 形式化引入 | 1 + f^2*dt^2 != 0 |
| (2.33) | `nonzero_semi_implicit_denominator_2_33` | 数学条件 | 形式化引入 | 1 + alpha^2*dt^2*f^2 != 0 |
| (2.35) | `nonzero_1_minus_gamma_dt_2_35` | 数学条件 | 形式化引入 | 1 − γΔt ≠ 0 |
| (2.35) | `nonzero_dt_2_35` | 数学条件 | 形式化引入 | Δt ≠ 0 |
| (2.36) | `nonzero_backward_denominator_2_36` | 数学条件 | 形式化引入 | 1 - gamma*dt != 0 |
| (3.1) | `mass_conservation_principle_3_1` | 第一性原理 | 原文 | 质量守恒作为第一性原理直接采用 (mass conservation adopted directly as a first principle, §3.1) |
| (3.19) | `boussinesq_volume_conservation_3_19` | 建模近似 | 原文 | 采用体积守恒近似 div_u = 0(即 (3.19) 本身,由 \|rho'\| << rho0 的 Boussinesq 量级论证支持) |
| (3.19) | `source_premise_identity_3_1` | 原文前提 | 形式化引入 | 使用 (3.1) 的精确摄动展开恒等式 w0 + s2 + dL = 0 |
| (3.21) | `nonzero_reference_density_3_21` | 数学条件 | 形式化引入 | rho0 != 0 |
| (3.22) | `nonzero_reference_density_3_22` | 数学条件 | 形式化引入 | rho0 != 0 |
| (3.24) | `nonzero_reference_density_3_24` | 数学条件 | 形式化引入 | rho0 != 0 |
| (3.34) | `nonzero_cell_width_3_34` | 数学条件 | 形式化引入 | dx != 0 |
| (3.35) | `nonzero_cell_width_3_35` | 数学条件 | 形式化引入 | dx != 0 |
| (4.19) | `nonzero_reference_density_4_19` | 数学条件 | 形式化引入 | rho0 != 0 |
| (4.19) | `scale_estimates_for_derivatives_4_19` | 建模近似 | 形式化引入 | T, L, H, U, W and P are characteristic scales, so time derivatives scale as 1/T, horizontal derivatives as 1/L and vertical derivatives as 1/H. |
| (4.19) | `f_star_order_Omega_4_19` | 建模近似 | 形式化引入 | \|f_*\| is of order Omega, so \|f_* u\| has scale Omega U. |
| (4.19) | `rho0_nonzero_4_19` | 定义性 | 形式化引入 | rho_0 != 0 |
| (4.19) | `asymptotic_small_term_neglect_4_19` | 建模近似 | 原文 | Terms much smaller than the retained leading-order vertical balance may be dropped in the asymptotic limit. |
| (4.20) | `nonzero_reference_density_4_20` | 数学条件 | 形式化引入 | rho0 != 0 |
| (4.20) | `density_perturbation_zero_4_20` | 建模近似 | 原文 | The density perturbation vanishes: \rho = 0 (absence of stratification, equivalently the limit \rho \rightarrow 0). |
| (4.23) | `nonzero_rotation_rate_4_23` | 数学条件 | 形式化引入 | Omega != 0 |
| (4.23) | `nonzero_time_scale_4_23` | 数学条件 | 形式化引入 | T != 0 |
| (4.23) | `characteristic_velocity_scale_4_23` | 建模近似 | 形式化引入 | Horizontal velocity components have a common nonzero characteristic scale U > 0. |
| (4.23) | `temporal_evolution_scale_4_23` | 建模近似 | 形式化引入 | The local temporal acceleration scales as \|\partial u/\partial t\| \sim U/T. |
| (4.23) | `coriolis_acceleration_scale_4_23` | 建模近似 | 形式化引入 | The Coriolis acceleration scales as \|f v\| \sim \Omega U, with \|f\| taken on the order of \Omega. |
| (4.23) | `nonzero_scales_4_23` | 数学条件 | 形式化引入 | T, U, and \Omega are nonzero, with T>0, U>0, and \Omega>0. |
| (4.23) | `definition_as_term_ratio_4_23` | 定义性 | 原文 | Ro_T is defined as the dimensionless ratio of the local time-rate scale to the Coriolis acceleration scale. |
| (4.24) | `nonzero_rotation_rate_4_24` | 数学条件 | 形式化引入 | Omega != 0 |
| (4.24) | `nonzero_length_scale_4_24` | 数学条件 | 形式化引入 | L != 0 |
| (4.24) | `advection_to_coriolis_ratio_4_24` | 定义性 | 原文 | The Rossby number is formed as an order-of-magnitude comparison of advective acceleration with Coriolis acceleration. |
| (4.24) | `characteristic_acceleration_scales_4_24` | 建模近似 | 形式化引入 | With characteristic velocity U and horizontal length scale L, advective acceleration scales as U^2/L and Coriolis acceleration as Omega U. |
| (4.24) | `advective_timescale_4_24` | 建模近似 | 形式化引入 | The characteristic advective time is T_adv ~ L/U. |
| (4.24) | `nonzero_characteristic_scales_4_24` | 数学条件 | 形式化引入 | U > 0 and Omega > 0 are nonzero characteristic scales. |
| (4.25) | `nonzero_rotation_rate_4_25` | 数学条件 | 形式化引入 | Omega != 0 |
| (4.25) | `nonzero_depth_scale_4_25` | 数学条件 | 形式化引入 | H != 0 |
| (4.26) | `nonzero_rotation_rate_4_26` | 数学条件 | 形式化引入 | Omega != 0 |
| (4.26) | `nonzero_length_scale_4_26` | 数学条件 | 形式化引入 | L != 0 |
| (4.26) | `nonzero_depth_scale_4_26` | 数学条件 | 形式化引入 | H != 0 |
| (4.26) | `nonzero_viscosity_4_26` | 数学条件 | 形式化引入 | nuE != 0 |
| (4.26) | `reynolds_number_definition_4_26` | 定义性 | 原文 | Re = U L / nu_E. |
| (5.19) | `nonzero_depth_5_19` | 原文前提 | 原文 | h != 0 |
| (5.24) | `nonzero_grid_spacing_5_24` | 数学条件 | 形式化引入 | dz != 0 |
| (5.26) | `nonzero_grid_spacing_5_26` | 数学条件 | 形式化引入 | dz != 0 |
| (5.34) | `real_part_interpretation_5_34` | 原文前提 | 原文 | the imaginary parts cancel since the scheme is real |
| (5.35) | `diffusion_number_range_5_35` | 原文前提 | 原文 | 0 ≤ D ≤ 1/2 |
| (5.42) | `nonnegative_diffusion_number_5_42` | 原文前提 | 原文 | 0 ≤ D |
| (5.7) | `nonzero_eddy_size_5_7` | 数学条件 | 形式化引入 | d != 0 |
| (6.22) | `nonzero_grid_spacing_6_22` | 数学条件 | 形式化引入 | dx != 0 |
| (6.27) | `complex_dispersion_relation_6_27` | 原文前提 | 原文 | 对 (6.21) 的蛙跳差分方程代入 Fourier 模态 exp(i(kx x − ω̃ Δt)) 得到复数色散关系 exp(−iω̃Δt) − exp(iω̃Δt) = −C(exp(ikxΔx) − exp(−ikxΔx)) |
| (6.29) | `nonzero_grid_spacing_6_29` | 数学条件 | 形式化引入 | dx != 0 |
| (6.29) | `courant_number_6_29` | 原文前提 | 原文 | C = u Δt / Δx  (6.22) |
| (6.29) | `exact_dispersion_relation_6_29` | 原文前提 | 原文 | ω = u kx |
| () | `nonzero_dt_1_25` | 数学条件 | 形式化引入 | Δt ≠ 0 |
| (4.1) | `reynolds_decomposition_definition_4_1` | 定义性 | 原文 | Each turbulent velocity variable u is defined as the sum of its mean <u> and its fluctuation u'. |
| (4.1) | `zero_mean_fluctuation_4_1` | 定义性 | 原文 | <u'> = 0 by definition of the averaging operation. |
| (4.2) | `averaging_operator_linearity_4_2` | 数学条件 | 形式化引入 | For deterministic factors a, b and fields f, g, the averaging operator satisfies \langle a f + b g \rangle = a\langle f \rangle + b\langle g \rangle. |
| (4.2) | `mean_fluctuation_zero_4_2` | 定义性 | 形式化引入 | \langle u ^ {\prime} \rangle = 0 and \langle v ^ {\prime} \rangle = 0. |
| (4.2) | `mean_field_average_invariant_4_2` | 数学条件 | 形式化引入 | \langle \langle u \rangle \langle v \rangle \rangle = \langle u \rangle \langle v \rangle and \langle \langle u \rangle v ^ {\prime} \rangle = \langle u \rangle \langle v ^ {\prime} \rangle, with the analogous identity for \langle v \rangle u ^ {\prime}. |
| (4.3) | `material_derivative_expansion_4_3` | 定义性 | 形式化引入 | \frac{du}{dt} = \frac{\partial u}{\partial t} + u\frac{\partial u}{\partial x} + v\frac{\partial u}{\partial y} + w\frac{\partial u}{\partial z} |
| (4.3) | `incompressibility_4_3` | 第一性原理 | 形式化引入 | \frac{\partial u}{\partial x} + \frac{\partial v}{\partial y} + \frac{\partial w}{\partial z} = 0 |
| (4.3) | `reynolds_average_linearity_and_commutation_4_3` | 数学条件 | 形式化引入 | \langle a+b\rangle=\langle a\rangle+\langle b\rangle,\quad \left\langle \frac{\partial f}{\partial x_i}\right\rangle=\frac{\partial \langle f\rangle}{\partial x_i},\quad \langle \nabla^2 f\rangle=\nabla^2\langle f\rangle |
| (4.3) | `constant_coefficients_4_3` | 第一性原理 | 形式化引入 | f,\ f_*,\ \rho_0,\ \nu\ \text{are independent of the averaging variable and may be pulled outside averages.} |
| (4.4) | `reynolds_decomposition_all_components_4_4` | 定义性 | 形式化引入 | v = ⟨v⟩ + v′ and w = ⟨w⟩ + w′, in addition to u = ⟨u⟩ + u′. |
| (4.4) | `zero_mean_fluctuations_4_4` | 定义性 | 形式化引入 | ⟨u′⟩ = ⟨v′⟩ = ⟨w′⟩ = 0. |
| (4.4) | `averaging_linearity_and_idempotence_4_4` | 数学条件 | 形式化引入 | The averaging operator is linear and satisfies ⟨⟨a⟩⟩ = ⟨a⟩ for every averaged field a. |
| (4.4) | `regularity_of_fields_4_4` | 数学条件 | 形式化引入 | The averaged and fluctuating velocity fields are sufficiently differentiable for the displayed partial derivatives to exist. |
| (4.5) | `turbulent_average_4_5` | 第一性原理 | 原文 | Angle brackets denote averaging over turbulent fluctuations. |
| (4.5) | `reynolds_identities_4_5` | 数学条件 | 形式化引入 | u=<u>+u', v=<v>+v', w=<w>+w', with <u'>=<v'>=<w'>=0 and <q'> = 0, so <ab>=<a><b>+<a'b'> for the needed velocity products. |
| (4.5) | `derivative_average_commutation_4_5` | 数学条件 | 形式化引入 | Turbulent averaging commutes with temporal and spatial differentiation: <∂q/∂x_i>=∂<q>/∂x_i. |
| (4.5) | `material_derivative_4_5` | 定义性 | 形式化引入 | d/dt = ∂/∂t + u∂/∂x + v∂/∂y + w∂/∂z. |
| (4.5) | `incompressibility_4_5` | 第一性原理 | 形式化引入 | ∂u/∂x + ∂v/∂y + ∂w/∂z = 0. |
| (4.5) | `constant_nu_4_5` | 数学条件 | 形式化引入 | The kinematic viscosity coefficient ν is spatially constant. |
| (4.6) | `unaveraged_z_momentum_equation_4_6` | 原文前提 | 原文 | Use the unaveraged z-momentum component from equations (3.22)–(3.24), in flux form with Coriolis term -f_* u, pressure gradient, buoyancy, and viscous diffusion. |
| (4.6) | `zero_mean_fluctuations_4_6` | 数学条件 | 形式化引入 | ⟨q′⟩ = 0 and ⟨q⟩ is independent of the turbulent-fluctuation average, so cross terms such as ⟨⟨a⟩ b′⟩ vanish. |
| (4.6) | `averaging_commutes_with_differentiation_4_6` | 数学条件 | 形式化引入 | ⟨∂_t q⟩ = ∂_t⟨q⟩ and ⟨∂_{x_i} F⟩ = ∂_{x_i}⟨F⟩ for the smooth fields involved. |
| (4.6) | `linear_terms_average_normally_4_6` | 数学条件 | 形式化引入 | Linear terms such as f_*u, ∂p/∂z, and ρ average by replacing each field by its mean. |
| (4.6) | `constant_kinematic_viscosity_4_6` | 第一性原理 | 形式化引入 | ν is spatially constant (or moved inside each derivative by the displayed flux convention), so ν∇²⟨w⟩ can be written as ∂_x(ν∂_x⟨w⟩) + ∂_y(ν∂_y⟨w⟩) + ∂_z(ν∂_z⟨w⟩). |
| (4.6) | `reference_density_nonzero_4_6` | 第一性原理 | 形式化引入 | ρ0 ≠ 0 and the Boussinesq reference-density normalization applies to the pressure-gradient term. |
| (4.7a) | `mean_incompressibility_4_7a` | 第一性原理 | 形式化引入 | \partial u/\partial x + \partial v/\partial y + \partial w/\partial z = 0 |
| (4.7a) | `anisotropic_two_eddy_viscosities_4_7a` | 建模近似 | 原文 | Horizontal eddy stresses use \mathcal{A}, while vertical eddy stresses use \nu_E. |
| (4.7a) | `eddy_stress_gradient_closure_4_7a` | 建模近似 | 形式化引入 | \nu\partial u/\partial x - \langle u'u'\rangle = \mathcal{A}\,\partial u/\partial x, \quad \nu\partial u/\partial y - \langle u'v'\rangle = \mathcal{A}\,\partial u/\partial y, \quad \nu\partial u/\partial z - \langle u'w'\rangle = \nu_E\,\partial u/\partial z. |
| (4.7a) | `coefficients_inside_derivatives_4_7a` | 数学条件 | 原文 | The spatially variable coefficients \mathcal{A} and \nu_E are differentiated together with the velocity gradients rather than pulled outside the derivatives. |
| (4.7a) | `drop_mean_brackets_4_7a` | 定义性 | 原文 | Replace bracket-averaged quantities \langle u\rangle,\langle v\rangle,\langle w\rangle,\langle p\rangle by u,v,w,p. |
| (4.7b) | `mean_flow_incompressible_4_7b` | 第一性原理 | 形式化引入 | \partial\langle u\rangle/\partial x + \partial\langle v\rangle/\partial y + \partial\langle w\rangle/\partial z = 0 |
| (4.7b) | `drop_averaging_brackets_4_7b` | 定义性 | 原文 | The averaged variables are renamed without angle brackets: (\langle u\rangle,\langle v\rangle,\langle w\rangle,\langle p\rangle) -> (u,v,w,p). |
| (4.7b) | `anisotropic_eddy_viscosity_selection_4_7b` | 定义性 | 原文 | Horizontal momentum fluxes use one eddy viscosity A, whereas vertical fluxes use a distinct eddy viscosity \nu_E. |
| (4.7b) | `stress_flux_gradient_closure_4_7b` | 建模近似 | 形式化引入 | The total molecular-plus-Reynolds y-momentum stresses are parameterized as \nu\partial\langle v\rangle/\partial x-\langle u'v'\rangle = A\partial\langle v\rangle/\partial x, \nu\partial\langle v\rangle/\partial y-\langle v'v'\rangle = A\partial\langle v\rangle/\partial y, and \nu\partial\langle v\rangle/\partial z-\langle v'w'\rangle = \nu_E\partial\langle v\rangle/\partial z. |
| (4.7b) | `retain_eddy_coefficients_inside_derivatives_4_7b` | 数学条件 | 原文 | The eddy viscosities are kept inside the spatial derivatives, giving \partial_x(A\partial_x v), \partial_y(A\partial_y v), and \partial_z(\nu_E\partial_z v). |
| (4.7c) | `averaged_continuity_4_7c` | 数学条件 | 形式化引入 | \partial_x\langle u\rangle+\partial_y\langle v\rangle+\partial_z\langle w\rangle=0 |
| (4.7c) | `anisotropic_eddy_viscosities_4_7c` | 建模近似 | 原文 | Horizontal diffusion uses the eddy viscosity \mathcal{A}; vertical diffusion uses \nu_E. |
| (4.7c) | `downgradient_stress_closure_4_7c` | 建模近似 | 形式化引入 | \nu\partial_x\langle w\rangle-\langle u'w'\rangle \;\widehat{=}\; \mathcal{A}\partial_x\langle w\rangle, \quad \nu\partial_y\langle w\rangle-\langle v'w'\rangle \;\widehat{=}\; \mathcal{A}\partial_y\langle w\rangle, \quad \nu\partial_z\langle w\rangle-\langle w'w'\rangle \;\widehat{=}\; \nu_E\partial_z\langle w\rangle. |
| (4.7c) | `coefficients_inside_divergence_4_7c` | 数学条件 | 原文 | The eddy viscosities are differentiated together with the fluxes rather than held fixed outside the derivatives. |
| (4.7c) | `boussinesq_buoyancy_scaling_4_7c` | 建模近似 | 形式化引入 | The buoyancy term is represented as -g\,\rho/\rho_0 with nonzero reference density \rho_0. |
| (4.7c) | `drop_averaging_brackets_4_7c` | 定义性 | 原文 | \langle w\rangle\mapsto w,\quad \langle u\rangle\mapsto u,\quad \langle v\rangle\mapsto v,\quad \langle p\rangle\mapsto p,\quad \langle\rho\rangle\mapsto\rho. |
| (4.8) | `molecular_diffusion_superseded_by_turbulent_dispersion_4_8` | 第一性原理 | 原文 | In the density equation, molecular diffusion of heat and salt is replaced by dispersion due to unresolved turbulent and subgrid motions. |
| (4.8) | `horizontal_density_diffusivity_equals_A_4_8` | 定义性 | 原文 | The horizontal eddy diffusivity for density is taken equal to the horizontal eddy viscosity A used in the momentum equations. |
| (4.8) | `vertical_density_diffusivity_equals_kappa_E_4_8` | 定义性 | 原文 | The vertical eddy diffusivity for density is kappa_E, distinct from the vertical eddy viscosity nu_E. |
| (4.8) | `advective_density_balance_4_8` | 数学条件 | 形式化引入 | The baseline density balance has the advective form D rho / Dt = -div q_disp, where q_disp is a diffusive or dispersive density flux. |
| (4.8) | `eddy_gradient_flux_closure_4_8` | 建模近似 | 形式化引入 | Turbulent density fluxes are represented by a gradient closure: q_x = -A rho_x, q_y = -A rho_y, q_z = -kappa_E rho_z. |
| (4.10) | `local_grid_dimensions_4_10` | 定义性 | 原文 | \Delta x and \Delta y are the local grid dimensions. |
| (4.12) | `advective_time_scale_4_12` | 定义性 | 形式化引入 | T \simeq L/U |
| (4.12) | `positive_scales_4_12` | 数学条件 | 形式化引入 | L > 0,\ U > 0,\ \Omega > 0 |
| (4.13) | `horizontal_length_scale_positive_4_13` | 定义性 | 原文 | L is the positive horizontal length scale assigned to the horizontal coordinates. |
| (4.13) | `small_aspect_ratio_4_13` | 第一性原理 | 原文 | For the geophysical flows under consideration, H/L << 1. |
| (4.13) | `large_scale_motion_regime_4_13` | 原文前提 | 原文 | The motions under consideration are large-scale geophysical motions. |
| (4.14) | `characteristic_horizontal_derivative_scaling_4_14` | 建模近似 | 形式化引入 | Horizontal velocity varies on scale $U$ over horizontal length $L$, so $\|\partial u/\partial x\|$ and $\|\partial v/\partial y\|$ are $O(U/L)$. |
| (4.14) | `characteristic_vertical_derivative_scaling_4_14` | 建模近似 | 原文 | Vertical velocity varies on scale $W$ over depth $H$, so $\|\partial w/\partial z\|$ is $O(W/H)$. |
| (4.14) | `horizontal_divergence_may_cancel_4_14` | 数学条件 | 原文 | The horizontal terms may balance in leading order, i.e. $\partial u/\partial x + \partial v/\partial y = 0$, so only an upper bound on $W/H$ follows. |
| (4.14) | `positive_length_scales_4_14` | 数学条件 | 形式化引入 | $H>0$ and $L>0$, so $H/L$ is defined and multiplying by $H$ preserves the inequality. |
| (4.15) | `positive_characteristic_scales_4_15` | 定义性 | 形式化引入 | U > 0, H > 0, and L > 0; W and U denote nonnegative characteristic velocity magnitudes. |
| (4.15) | `asymptotic_order_composition_4_15` | 数学条件 | 形式化引入 | For nonnegative Q and positive epsilon, Q \lesssim epsilon and epsilon \ll 1 imply Q \ll 1. |
| (4.16) | `pressure_gradient_scales_as_coriolis_4_16` | 建模近似 | 原文 | In the scaling estimate, the pressure-gradient acceleration P/(\rho_0 L) has the same scale as the rotation terms, namely \Omega U. |
| (4.16) | `rho0_L_nonzero_4_16` | 数学条件 | 形式化引入 | \rho_0 \neq 0 and L \neq 0 so that P/(\rho_0 L) is defined and multiplication by \rho_0 L is valid. |
| (4.17) | `dissipation_cannot_dominate_coriolis_4_17` | 原文前提 | 原文 | Both horizontal and vertical dissipation are at most of the order of the Coriolis term. |
| (4.17) | `characteristic_scales_4_17` | 数学条件 | 形式化引入 | Horizontal velocity scales as U, horizontal spatial derivatives as 1/L, and vertical derivatives as 1/H. |
| (4.17) | `coriolis_ordering_4_17` | 建模近似 | 形式化引入 | The horizontal Coriolis term -f v scales as Ω U. |
| (4.17) | `eddy_coefficient_scaling_4_17` | 建模近似 | 形式化引入 | A and ν_E are smooth enough and vary on the horizontal and vertical scales L and H, so the divergence-form dissipation terms scale as A U/L^2 and ν_E U/H^2. |
| (4.18) | `rotation_rate_positive_4_18` | 第一性原理 | 形式化引入 | Omega > 0 |
| (4.21c) | `reference_density_nonzero_4_21c` | 数学条件 | 形式化引入 | \rho_0 \neq 0 |
| (4.21e) | `density_flux_conservation_4_21e` | 第一性原理 | 形式化引入 | Before using incompressibility, rho satisfies the flux-form balance d(rho)/dt? No—partial_t rho + div(rho u) = diffusion. |
| (4.21e) | `smooth_fields_4_21e` | 数学条件 | 形式化引入 | u, v, w, and rho are differentiable enough for the product rule and divergence to apply. |
| (4.21e) | `eddy_diffusivity_parameterization_4_21e` | 建模近似 | 原文 | Horizontal diffusivity A and vertical eddy diffusivity kappa_E parameterize the diffusive density flux divergence, possibly as constants or flow/grid-dependent functions. |
| (4.21e) | `recapitulation_of_simplified_system_4_21e` | 原文前提 | 原文 | The 4.21 system is a recapitulation of equations already simplified by the Boussinesq approximation and preceding developments, rather than a newly introduced primitive equation. |
| (4.22b) | `sufficient_smoothness_for_product_rule_4_22b` | 数学条件 | 形式化引入 | The velocity components u, v, and w are sufficiently differentiable for the product rule and for the displayed derivatives to exist. |
| (4.22c) | `sufficient_field_smoothness_4_22c` | 数学条件 | 形式化引入 | The fields u, v, w, and rho are sufficiently differentiable that the product rule can be applied to (u rho), (v rho), and (w rho). |
| (4.27) | `characteristic_scales_4_27` | 定义性 | 形式化引入 | H is a vertical length scale, U is a horizontal velocity scale, Delta rho is a characteristic density anomaly, L is a horizontal length scale, and rho0 is a nonzero reference density. |
| (4.27) | `density_anomaly_vertical_scale_4_27` | 建模近似 | 形式化引入 | The density anomaly changes by O(Delta rho) over the vertical scale H. |
| (4.27) | `horizontal_gradient_and_inertial_scales_4_27` | 建模近似 | 形式化引入 | Horizontal gradients scale as ∂/∂x ~ 1/L and horizontal inertia scales as U^2/L. |
| (4.27) | `scale_comparison_4_27` | 建模近似 | 形式化引入 | Dimensionless ratios are estimated by comparing characteristic term magnitudes, disregarding order-unity coefficients. |
| (4.28) | `bottom_geometry_and_normal_4_28` | 定义性 | 原文 | The bottom is the surface z - b(x,y) = 0, whose normal direction is proportional to (-∂b/∂x, -∂b/∂y, 1). |
| (4.28) | `bottom_impermeable_and_immobile_4_28` | 第一性原理 | 原文 | The bottom is not crossed by the flow and is immobile, so the fluid velocity normal to it vanishes. |
| (4.28) | `smooth_fields_4_28` | 数学条件 | 形式化引入 | b(x,y) and the velocity components are differentiable enough for the surface derivatives and boundary evaluation to be defined. |
| (4.29) | `bottom_material_immobile_4_29` | 第一性原理 | 原文 | The bottom is a material, immobile surface not crossed by the flow. |
| (4.29) | `bottom_elevation_surface_4_29` | 定义性 | 形式化引入 | At the bottom, z = b(x,y); differentiation is evaluated on this surface. |
| (4.29) | `bottom_time_independent_4_29` | 第一性原理 | 原文 | ∂b/∂t = 0. |
| (4.29) | `vertical_particle_velocity_4_29` | 数学条件 | 原文 | Along a fluid trajectory, dz/dt = w. |
| (4.29) | `horizontal_particle_velocity_4_29` | 定义性 | 形式化引入 | Along the same fluid trajectory, dx/dt = u and dy/dt = v. |
| (4.30) | `surface_unique_height_graph_4_30` | 第一性原理 | 原文 | Excluding overturning waves, the free surface is single-valued and can be written as z = eta(x, y, t). |
| (4.30) | `boundary_equation_4_30` | 定义性 | 原文 | The free-surface boundary is the level set F = z - eta(x, y, t) = 0. |
| (4.30) | `free_surface_is_material_surface_4_30` | 第一性原理 | 原文 | The free surface is a material surface: a boundary function F vanishes identically for fluid parcels remaining on it, so dF/dt = 0 along that boundary. |
| (4.31) | `free_surface_is_material_4_31` | 第一性原理 | 原文 | There is no appreciable mass penetration across the free surface, so it is a material surface. |
| (4.31) | `free_surface_graph_no_z_dependence_4_31` | 定义性 | 形式化引入 | The free surface is represented by z = η(x,y,t), so η is independent of z and ∂η/∂z = 0. |
| (4.31) | `material_derivative_formula_4_31` | 数学条件 | 形式化引入 | Along a fluid trajectory, d/dt = ∂/∂t + u ∂/∂x + v ∂/∂y + w ∂/∂z, and dz/dt = w. |
| (4.31) | `sufficient_smoothness_4_31` | 数学条件 | 形式化引入 | η and the velocity components are sufficiently differentiable near the free surface. |
| (4.32) | `negligible_surface_tension_4_32` | 建模近似 | 原文 | Surface-tension effects are neglected at the air-sea interface (equivalently, the surface-tension pressure jump is set to zero). |
| (4.32) | `interface_normal_stress_balance_4_32` | 第一性原理 | 原文 | At the air-sea interface, the normal tractions exerted by the atmosphere and ocean balance because the interface has negligible inertia. |
| (4.32) | `negligible_normal_viscous_traction_4_32` | 建模近似 | 形式化引入 | Normal viscous traction at the air-sea interface is negligible relative to pressure, so the ocean-side normal stress is represented by $p_{sea}$. |
| (4.33) | `z_positive_upward_4_33` | 定义性 | 形式化引入 | z is positive upward, so the hydrostatic gradient is dp/dz=-rho*g. |
| (4.33) | `reference_density_in_surface_layer_4_33` | 建模近似 | 形式化引入 | Across 0 <= z <= eta, the hydrostatic density is approximated by the constant reference density rho=rho0. |
| (4.33) | `atmospheric_pressure_at_surface_equals_sea_level_value_4_33` | 建模近似 | 形式化引入 | p_atm(z=eta) is approximated by p_atmatsealevel. |
| (4.34) | `tangential_stress_continuity_4_34` | 第一性原理 | 原文 | At the air-sea interface the tangential stress on the two sides is continuous. |
| (4.34) | `wind_stress_exerted_on_sea_4_34` | 定义性 | 原文 | $\tau^x$ and $\tau^y$ are the interfacial stress components exerted by the atmosphere onto the sea. |
| (4.34) | `near_horizontal_interface_4_34` | 建模近似 | 形式化引入 | Surface-slope contributions are neglected so that tangential stress components are represented by the vertical shear fluxes $\rho_0\nu_E\partial u/\partial z$ and $\rho_0\nu_E\partial v/\partial z$. |
| (4.34) | `boussinesq_vertical_stress_definition_4_34` | 定义性 | 形式化引入 | The vertical shear stresses associated with the eddy-viscosity terms are $\tau_{zx}=\rho_0\nu_E\partial u/\partial z$ and $\tau_{zy}=\rho_0\nu_E\partial v/\partial z$. |
| (4.36) | `air_sea_heat_exchange_law_prescribed_4_36` | 原文前提 | 原文 | At the air-sea interface the vertical heat flux is prescribed by a law F(T_sea, T_air, u_10, cloudiness, moisture, ...), determined from observations or exchange laws. |
| (4.36) | `vertical_heat_flux_gradient_diffusion_4_36` | 定义性 | 原文 | The vertical turbulent heat flux in the ocean is represented as -κ_T ∂T/∂z. |
| (4.36) | `interface_flux_matching_at_eta_4_36` | 第一性原理 | 原文 | The prescribed air-sea heat flux F is set equal to the ocean-side diffusive heat flux evaluated at the actual sea surface z = η. |
| (4.37) | `linearized_equation_of_state_4_37` | 建模近似 | 原文 | \rho = -\alpha T + \beta S |
| (4.37) | `constant_eos_coefficients_4_37` | 数学条件 | 形式化引入 | The linearized expansion coefficients \alpha and \beta are constant with respect to z. |
| (4.37) | `common_turbulent_diffusivity_4_37` | 第一性原理 | 原文 | The same turbulent diffusivity \nu_E multiplies the vertical derivatives of \rho, T, and S. |
| (4.37) | `vertical_smoothness_4_37` | 数学条件 | 形式化引入 | The fields T, S, and \rho are differentiable in z over the region or boundary where the relation is applied. |
| (4.38) | `prescribed_boundary_value_4_38` | 第一性原理 | 原文 | The boundary condition prescribes the value T_b for the numerical variable tilde{T} at the boundary. |
| (4.38) | `node_placed_at_boundary_4_38` | 离散化 | 原文 | Grid node m is placed exactly on the boundary. |
| (4.39) | `straddling_nodes_4_39` | 离散化 | 原文 | Two grid nodes straddle the boundary x_b, with one slightly inside and the other slightly outside the domain. |
| (4.39) | `equidistant_half_grid_spacing_4_39` | 离散化 | 形式化引入 | The nodes are x_1 = x_b - \Delta x/2 and x_2 = x_b + \Delta x/2. |
| (4.39) | `nodal_values_sample_field_4_39` | 离散化 | 形式化引入 | \tilde{T}_1 = T(x_1) and \tilde{T}_2 = T(x_2) for the local Taylor-expansion analysis. |
| (4.39) | `smooth_temperature_field_4_39` | 数学条件 | 形式化引入 | T is at least five times differentiable in a neighborhood of x_b. |
| (4.39) | `retain_second_order_error_4_39` | 建模近似 | 原文 | Terms of order O(\Delta x^4) in the divided difference are neglected after retaining the leading O(\Delta x^2) truncation term. |
| (4.40) | `boundary_flux_condition_4_40` | 第一性原理 | 原文 | $-\kappa_T(\partial T/\partial x) = q_b$ at the boundary |
| (4.40) | `second_order_truncation_4_40` | 建模近似 | 原文 | In the boundary gradient approximation, neglect the $O(\Delta x^2)$ term $(\Delta x^2/24)\,\partial^3T/\partial x^3\|_{x_b}$. |
| (4.40) | `nonzero_kappa_T_4_40` | 数学条件 | 形式化引入 | $\kappa_T \neq 0$ |
| (4.41) | `smooth_temperature_near_boundary_4_41` | 数学条件 | 形式化引入 | T(x) is sufficiently smooth near x_b to admit a local Taylor expansion through the second derivative, with a remainder. |
| (4.41) | `symmetric_half_cell_nodes_4_41` | 离散化 | 形式化引入 | The two nodal values satisfy \tilde{T}_1 = T(x_b - \Delta x/2) and \tilde{T}_2 = T(x_b + \Delta x/2), up to the discretization interpretation of the tilde variables; in particular, x_b lies midway between the two nodes separated by \Delta x. |
| (4.41) | `second_order_extrapolation_retains_through_curvature_4_41` | 建模近似 | 原文 | The symmetric average is retained through its second-order, O(\Delta x^2), curvature term and higher-order terms are dropped. |
| (4.42) | `continuous_total_flux_boundary_condition_4_42` | 原文前提 | 原文 | q_b = u_b T(x_b) - kappa_T (partial T / partial x)\|_{x_b} |
| (4.42) | `boundary_midway_between_nodes_4_42` | 离散化 | 形式化引入 | x_1 = x_b - Delta x/2 and x_2 = x_b + Delta x/2 |
| (4.42) | `neglect_finite_difference_truncation_terms_4_42` | 建模近似 | 形式化引入 | Terms of order Delta x^2, namely (Delta x^2/24) partial^3 T/partial x^3 and (Delta x^2/8) partial^2 T/partial x^2, are omitted. |
| (4.43) | `nonzero_grid_spacing_4_43` | 离散化 | 形式化引入 | \Delta x \neq 0 |
| (4.43) | `nonzero_denominator_4_43` | 数学条件 | 形式化引入 | 2\kappa_T + u_b \Delta x \neq 0 |
| (4.43) | `boundary_diffusivity_identification_4_43` | 定义性 | 形式化引入 | \kappa_b = \kappa_T \quad \text{(or } \kappa_b \text{ denotes the boundary value of } \kappa_T\text{)} |
| (4.44) | `ending_node_at_boundary_4_44` | 离散化 | 原文 | x_m is the ending grid node and lies exactly at the boundary. |
| (4.44) | `uniform_grid_spacing_4_44` | 离散化 | 形式化引入 | x_m - x_{m-1} = \Delta x with \Delta x > 0. |
| (4.44) | `nodal_value_identification_4_44` | 定义性 | 形式化引入 | \tilde{T}_m = T(x_m) and \tilde{T}_{m-1} = T(x_{m-1}). |
| (4.44) | `smooth_temperature_field_4_44` | 数学条件 | 形式化引入 | T(x) is sufficiently smooth near x_m, with at least two continuous derivatives, so that its Taylor expansion about x_m is valid. |
| (4.44) | `first_order_truncation_4_44` | 建模近似 | 原文 | The two-point difference approximates the derivative at x_m to first order, so the remaining O(\Delta x) error is suppressed in the \simeq notation. |
| (4.45) | `smooth_temperature_field_4_45` | 数学条件 | 形式化引入 | T(x) is sufficiently smooth near x_i for symmetric Taylor expansions through fifth order to be valid. |
| (4.45) | `uniform_discrete_grid_4_45` | 离散化 | 形式化引入 | The sampled values satisfy T_{i+k} = T(x_i + k h) with uniform spacing h = Delta x for k = -2, -1, 0, 1, 2. |
| (4.45) | `centered_fourth_order_stencil_4_45` | 离散化 | 原文 | Approximate dT/dx at x_i by a centered linear combination of the symmetric divided differences at distances h and 2h, chosen to be fourth order accurate. |
| (4.46) | `definition_of_discretization_error_4_46` | 定义性 | 原文 | \epsilon_u := \tilde{u} - u, where \tilde{u} is the exact solution of the discretized equation and u is the solution of the continuous equation. |
| (4.47) | `source_terms_order_delta_t_4_47` | 原文前提 | 原文 | The source terms in the error equations are $O(\Delta t)$. |
| (4.47) | `consistent_scheme_4_47` | 离散化 | 原文 | The numerical scheme is consistent, so the error-equation source terms vanish as $\Delta t\to0$. |
| (4.47) | `proportional_error_response_4_47` | 建模近似 | 原文 | The velocity errors $\epsilon_u$ and $\epsilon_v$ have the same asymptotic order as, and respond proportionally to, the $O(\Delta t)$ source terms. |
| (4.48) | `leading_error_power_law_ansatz_4_48` | 建模近似 | 原文 | The leading discretization error has the single power-law form a \Delta t^m, where a is an unknown coefficient and m may or may not be known. |
| (4.49) | `same_error_constants_across_steps_4_49` | 建模近似 | 形式化引入 | The error ansatz uses the same coefficient a and order m for both time steps, so replacing \Delta t by 2\Delta t yields a(2\Delta t)^m. |
| (4.49) | `step_solution_notation_4_49` | 定义性 | 原文 | \tilde{u}_{\Delta t} denotes the numerical solution obtained with step \Delta t, and \tilde{u}_{2\Delta t} denotes the numerical solution obtained with step 2\Delta t. |
| (4.50) | `time_step_power_nonzero_4_50` | 数学条件 | 形式化引入 | \Delta t^m \neq 0 |
| (4.50) | `richardson_denominator_nonzero_4_50` | 数学条件 | 形式化引入 | 2^m - 1 \neq 0 |
| (4.51) | `constant_error_coefficient_4_51` | 建模近似 | 形式化引入 | The same resolution-independent constants a and m govern the asymptotic error expansions at time steps Δt and 2Δt. |
| (4.51) | `m_positive_4_51` | 数学条件 | 形式化引入 | The error order satisfies m > 0, so 2^m - 1 != 0. |
| (4.51) | `same_moment_evaluation_4_51` | 离散化 | 原文 | \tilde u_{2\Delta t}, \tilde u_{\Delta t}, and u are compared at the same physical time t rather than at the same time-step index. |
| (4.51) | `higher_resolution_error_4_51` | 定义性 | 原文 | epsilon_u denotes the error of the higher-resolution numerical solution \tilde u_{\Delta t} relative to the exact solution u. |
| (4.52) | `leading_order_error_model_4_52` | 建模近似 | 原文 | epsilon_u = tilde u - u = a Delta t^m represents the leading discretization error. |
| (4.52) | `positive_error_order_4_52` | 数学条件 | 形式化引入 | m > 0, so that 2^m - 1 is nonzero. |
| (4.52) | `drop_higher_order_terms_4_52` | 建模近似 | 原文 | Higher-order error terms are discarded when estimating a and forming the corrected value. |
| (4.52) | `corrected_value_definition_4_52` | 定义性 | 形式化引入 | In equation 4.52, tilde u denotes the Richardson-corrected estimate obtained by subtracting the estimated error from tilde u_Delta t. |
| (4.53) | `asymptotic_error_expansion_with_remainder_4_53` | 建模近似 | 原文 | \tilde u_{\Delta t}=u+a\Delta t^m+O(\Delta t^{m+1}) and \tilde u_{2\Delta t}=u+a(2\Delta t)^m+O(\Delta t^{m+1}). |
| (4.53) | `richardson_order_gain_4_53` | 建模近似 | 原文 | After elimination of the leading a\Delta t^m term, the residual error is of order \Delta t^{m+1}. |
| (4.53) | `nonzero_two_grid_factor_4_53` | 数学条件 | 形式化引入 | m>0, so 2^m-1\ne 0. |
| (4.54) | `third_evaluation_at_4dt_4_54` | 离散化 | 原文 | A third numerical evaluation is available at time step 4 Delta t. |
| (4.54) | `asymptotic_resolution_regime_4_54` | 建模近似 | 原文 | The estimate is used in a regime where the leading power-law error dominates to sufficient accuracy. |
| (4.54) | `nonzero_separation_4_54` | 数学条件 | 形式化引入 | Delta t > 0, m is real, a != 0, and 2^m - 1 != 0, so the displayed differences are nonzero. |
| (15.1) | `nonzero_reference_density_15_1` | 数学条件 | 形式化引入 | rho0 != 0 |
| (15.10) | `nonzero_depth_15_10` | 数学条件 | 形式化引入 | h != 0 |
| (15.10) | `nonzero_initial_depth_15_10` | 数学条件 | 形式化引入 | H != 0 |
| (15.12) | `nonzero_deformation_radius_15_12` | 原文前提 | 原文 | R != 0 |
| (15.12) | `candidate_profile_15_12` | 第一性原理 | 原文 | h(x)=H(1−exp((x−d)/R)) |
| (15.13) | `geostrophic_final_15_11` | 第一性原理 | 原文 | -f v = -g' dh/dx |
| (15.13) | `depth_profile_15_12` | 第一性原理 | 原文 | h(x) = H(1 - exp((x-d)/R)) |
| (15.13) | `deformation_radius_15_14` | 原文前提 | 原文 | R = sqrt(g'H)/f |
| (15.13) | `nonzero_f_15_13` | 数学条件 | 形式化引入 | f != 0 |
| (15.13) | `positive_reduced_gravity_layer_15_13` | 数学条件 | 形式化引入 | g' H > 0 |
| (15.14) | `positive_initial_thickness_15_14` | 第一性原理 | 原文 | H > 0 |
| (15.14) | `nonnegative_reduced_gravity_15_14` | 数学条件 | 形式化引入 | g' >= 0 |
| (15.14) | `nonzero_coriolis_15_14` | 数学条件 | 形式化引入 | f != 0 |
| (15.23) | `potential_vorticity_15_10` | 第一性原理 | 原文 | (f + ∂v/∂x)(x)/h(x) = f/H |
| (15.23) | `nonzero_layer_thickness_15_23` | 数学条件 | 形式化引入 | h(x) != 0 |
| (15.23) | `nonzero_initial_thickness_15_23` | 数学条件 | 形式化引入 | H != 0 |
| (15.23) | `v_differentiable_15_23` | 数学条件 | 形式化引入 | v is differentiable at x |
| (15.26) | `nonzero_undisturbed_depth_15_26` | 数学条件 | 形式化引入 | H != 0 |
| (15.29) | `potential_vorticity_rearranged_15_23_for_1529` | 第一性原理 | 原文 | f + ∂v/∂x = (f/H) h(x) |
| (15.29) | `v_differentiable_15_29` | 数学条件 | 形式化引入 | v is differentiable at x |
| (15.29) | `nonzero_initial_thickness_15_29` | 数学条件 | 形式化引入 | H != 0 |
| (15.3) | `geostrophic15_1` | 第一性原理 | 原文 | -f v = -(1/rho0) d p/dx |
| (15.3) | `hydrostatic15_2` | 第一性原理 | 原文 | d p/dz = -rho g |
| (15.3) | `nonzero_coefficients` | 数学条件 | 形式化引入 | f != 0 and rho0 != 0 |
| (15.3) | `mixed_partials` | 数学条件 | 形式化引入 | p_x is differentiable in z, rho is differentiable in x, and p_xz = p_zx |
| (15.30a) | `reduced_gravity_12_19a_15_30a` | 第一性原理 | 原文 | ∂u/∂t + u∂u/∂x + v∂u/∂y - f v = -g'∂h/∂x (12.19a) |
| (15.30a) | `f_positive_15_30a` | 第一性原理 | 原文 | f > 0 |
| (15.30a) | `no_y_variation_u_15_30a` | 第一性原理 | 原文 | ∂u/∂y = 0 |
| (15.30b) | `nonzero_layer_depth_15_30b` | 数学条件 | 形式化引入 | h != 0 |
| (15.30c) | `reduced_gravity_12_19c_15_30c` | 第一性原理 | 原文 | ∂h/∂t + ∂(h u)/∂x + ∂(h v)/∂y = 0 (12.19c) |
| (15.30c) | `no_y_flux_15_30c` | 第一性原理 | 原文 | ∂(h v)/∂y = 0 |
| (15.32) | `nonzero_undisturbed_depth_15_32` | 数学条件 | 形式化引入 | H != 0 |
| (15.34) | `nonzero_forced_frequency_denominator_15_34` | 数学条件 | 形式化引入 | rho0*H*(f^2−ω^2) != 0 |
| (15.34) | `nonzero_frequency_radius_15_34` | 数学条件 | 形式化引入 | Rω != 0 |
| (15.35) | `nonzero_forced_frequency_denominator_15_35` | 数学条件 | 形式化引入 | rho0*H*(f^2−ω^2) != 0 |
| (15.35) | `nonzero_frequency_15_35` | 数学条件 | 形式化引入 | omega != 0 |
| (15.35) | `nonzero_frequency_radius_15_35` | 数学条件 | 形式化引入 | Rω != 0 |
| (15.36) | `nonzero_forced_displacement_denominator_15_36` | 数学条件 | 形式化引入 | rho0*g'*H*ω != 0 |
| (15.36) | `nonzero_frequency_radius_15_36` | 数学条件 | 形式化引入 | Rω != 0 |
| (15.37) | `positive_initial_thickness_15_37` | 第一性原理 | 原文 | H > 0 |
| (15.37) | `nonnegative_reduced_gravity_15_37` | 数学条件 | 形式化引入 | g' >= 0 |
| (15.37) | `subinertial_frequency_15_37` | 数学条件 | 形式化引入 | f^2 - omega^2 > 0 |
| (15.39) | `trajectory_differentiable_15_39` | 数学条件 | 形式化引入 | x and v are differentiable functions of t at the point t |
| (15.39) | `material_momentum_15_39` | 第一性原理 | 原文 | deriv v t + f * deriv x t = τ/(ρ0 h) |
| (15.4) | `geostrophic_y15_4` | 第一性原理 | 原文 | f u = -(1/rho0) d p/dy |
| (15.4) | `hydrostatic15_2_y` | 第一性原理 | 原文 | d p/dz = -rho g |
| (15.4) | `nonzero_coefficients_y` | 数学条件 | 形式化引入 | f != 0 and rho0 != 0 |
| (15.4) | `mixed_partials_y` | 数学条件 | 形式化引入 | p_y is differentiable in z, rho is differentiable in y, and p_yz = p_zy |
| (15.41) | `nonzero_reference_density_15_41` | 数学条件 | 形式化引入 | rho0 != 0 |
| (15.41) | `nonzero_undisturbed_depth_15_41` | 数学条件 | 形式化引入 | H != 0 |
| (15.41) | `impulse_approximation_15_41` | 离散化 | 原文 | I = (1/(rho0*H)) ∫_event τ dt is the source's ≃ approximation |
| (15.42) | `initial_velocity_zero_15_42` | 第一性原理 | 原文 | v_initial = 0 |
| (15.42) | `endpoint_impulse_15_40` | 第一性原理 | 原文 | (v + f*x) − (0 + f*X) = I |
| (15.43) | `potential_vorticity_rearranged_15_23` | 第一性原理 | 原文 | f + ∂v/∂x = (f/H) h(x) |
| (15.43) | `nonzero_layer_thickness_15_43` | 数学条件 | 形式化引入 | h(x) != 0 |
| (15.43) | `nonzero_initial_thickness_15_43` | 数学条件 | 形式化引入 | H != 0 |
| (15.43) | `v_differentiable_15_43` | 数学条件 | 形式化引入 | v is differentiable at x |
| (15.45) | `geostrophic_final_15_45` | 第一性原理 | 原文 | −f v = −g' dh/dx |
| (15.45) | `postevent_depth_profile_15_44` | 第一性原理 | 原文 | h(x)=H−A exp(−x/R) |
| (15.45) | `deformation_radius_15_45` | 原文前提 | 原文 | R=sqrt(g'H)/f |
| (15.45) | `positive_constants_15_45` | 数学条件 | 形式化引入 | f ≠ 0, H > 0, g' > 0 |
| (15.46) | `nonzero_coriolis_15_46` | 数学条件 | 形式化引入 | f != 0 |
| (15.47) | `v_momentum_15_30b` | 第一性原理 | 原文 | ∂v/∂t + u ∂v/∂x + f u = τ/(ρ0 h) |
| (15.47) | `steady_balance_15_47` | 第一性原理 | 原文 | ∂v/∂t + u ∂v/∂x = 0 |
| (15.47) | `nonzero_f_15_47` | 数学条件 | 形式化引入 | f != 0 |
| (15.47) | `nonzero_rho0_15_47` | 数学条件 | 形式化引入 | rho0 != 0 |
| (15.47) | `nonzero_layer_thickness_15_47` | 数学条件 | 形式化引入 | h(t,x,y) != 0 |
| (15.48) | `nonzero_coriolis_15_48` | 数学条件 | 形式化引入 | f != 0 |
| (15.5) | `explicit_finite_difference_15_5` | 离散化 | 原文 | (v1-v2)/Δz = -g/(ρ0 f) · (ρ2-ρ1)/Δx |
| (15.5) | `nonzero_f_15_5` | 数学条件 | 形式化引入 | f != 0 |
| (15.5) | `nonzero_rho0_15_5` | 数学条件 | 形式化引入 | rho0 != 0 |
| (15.5) | `nonzero_dz_15_5` | 数学条件 | 形式化引入 | Δz != 0 |
| (15.5) | `nonzero_dx_15_5` | 数学条件 | 形式化引入 | Δx != 0 |
| (15.57) | `nonzero_timescale_15_57` | 数学条件 | 形式化引入 | T != 0 |
| (15.57) | `nonzero_gradient_scale_15_57` | 数学条件 | 形式化引入 | F != 0 |
| (15.6) | `reduced_gravity_12_19a` | 第一性原理 | 原文 | ∂u/∂t + u ∂u/∂x + v ∂u/∂y - f v = -g' ∂h/∂x (equation 12.19a) |
| (15.6) | `no_y_variation_15_6` | 第一性原理 | 原文 | ∂u/∂y = 0 for all t, x, y |
| (15.60) | `nonzero_scale_length_15_60` | 数学条件 | 形式化引入 | L != 0 |
| (15.62) | `nonzero_coordinate_jacobian_15_62` | 数学条件 | 形式化引入 | ∂x/∂ξ != 0 |
| (15.69) | `moving_cell_balance_15_69` | 第一性原理 | 原文 | d/dt[(x_{i+1/2}−x_{i−1/2})c_i] + qhat_R − qhat_L = 0 |
| (15.69) | `differentiable_cell_data_15_69` | 数学条件 | 形式化引入 | Δx and c are differentiable functions of t at t |
| (15.7) | `reduced_gravity_12_19b` | 第一性原理 | 原文 | ∂v/∂t + u ∂v/∂x + v ∂v/∂y + f u = -g' ∂h/∂y (equation 12.19b) |
| (15.7) | `no_y_variation_v_15_7` | 第一性原理 | 原文 | ∂v/∂y = 0 for all t, x, y |
| (15.7) | `no_y_variation_h_15_7` | 第一性原理 | 原文 | ∂h/∂y = 0 for all t, x, y |
| (15.74) | `nonzero_cell_width_15_74` | 数学条件 | 形式化引入 | dx != 0 |
| (15.78) | `nonzero_left_gradient_15_78` | 数学条件 | 形式化引入 | (c_i - c_{i-1}) != 0 |
| (15.79) | `nonzero_gradient_denominator_15_79` | 数学条件 | 形式化引入 | (c_{i+1}^n - c_i^n) != 0 |
| (15.80) | `nonzero_left_gradient_15_80` | 数学条件 | 形式化引入 | c_i − c_{i-1} ≠ 0 |
| (15.80) | `nonzero_right_gradient_15_80` | 数学条件 | 形式化引入 | c_{i+1} − c_i ≠ 0 |
| (15.81) | `C_between_zero_and_one_15_81` | 原文前提 | 原文 | 0 < C < 1 |
| (15.81) | `worst_case_tvd_lower_15_81` | 原文前提 | 原文 | 0 ≤ C + C(1-C)/2 · (0 - Φ_{i-1/2}) |
| (15.82) | `C_between_zero_and_one_15_82` | 原文前提 | 原文 | 0 < C < 1 |
| (15.82) | `worst_case_tvd_upper_15_82` | 原文前提 | 原文 | C + C(1-C)/2 · Q ≤ 1, where Q = Φ_{i+1/2}/r_{i+1/2} |
| (15.83) | `C_between_zero_and_one_15_83` | 原文前提 | 原文 | 0 < C < 1 |
| (15.83) | `nonnegative_limiter_15_83` | 原文前提 | 原文 | 0 ≤ φ_L and 0 ≤ q |
| (15.83) | `uniform_left_bound_15_83` | 原文前提 | 原文 | φ_L ≤ 2/(1−C) |
| (15.83) | `uniform_right_bound_15_83` | 原文前提 | 原文 | q ≤ 2/C |
| (15.84) | `uniform_phi_bound_15_83` | 原文前提 | 原文 | ∀ C, 0 < C < 1 → Φ ≤ 2/(1−C) |
| (15.84) | `uniform_ratio_bound_15_83` | 原文前提 | 原文 | ∀ C, 0 < C < 1 → Φ/r ≤ 2/C |
| (15.9) | `nonzero_depth_15_9` | 数学条件 | 形式化引入 | h != 0 |
| (16.1) | `temporal_rossby_Omega_nonzero` | 数学条件 | 形式化引入 | Omega != 0 |
| (16.1) | `temporal_rossby_T_nonzero` | 数学条件 | 形式化引入 | T != 0 |
| (16.2) | `rossby_Omega_nonzero` | 数学条件 | 形式化引入 | Omega != 0 |
| (16.2) | `rossby_L_nonzero` | 数学条件 | 形式化引入 | L != 0 |
| (16.3) | `ekman_Omega_nonzero` | 数学条件 | 形式化引入 | Omega != 0 |
| (16.3) | `ekman_H_nonzero` | 数学条件 | 形式化引入 | H != 0 |
| (2.12) | `coriolis_parameter_definition` | 定义性 | 原文 | The Coriolis parameter is defined by f = 2Ω. |
| (2.12) | `V_nonnegative_wlog` | 原文前提 | 原文 | The amplitude V may be chosen nonnegative without loss of generality. |
| (2.13a) | `coriolis_parameter_definition` | 定义性 | 原文 | The Coriolis parameter is defined by f = 2Ω. |
| (2.13a) | `V_nonnegative_wlog` | 原文前提 | 原文 | The amplitude V may be chosen nonnegative without loss of generality. |
| (2.13a) | `f_nonzero` | 数学条件 | 形式化引入 | f = 2Ω is nonzero (equivalently Ω ≠ 0). |
| (2.13a) | `initial_position_constants` | 定义性 | 原文 | x_0 and y_0 are constants of integration determined by the particle's initial coordinates. |
| (2.13b) | `coriolis_parameter_definition` | 定义性 | 原文 | The Coriolis parameter is defined by f = 2Ω. |
| (2.13b) | `V_nonnegative_wlog` | 原文前提 | 原文 | The amplitude V may be chosen nonnegative without loss of generality. |
| (2.13b) | `f_nonzero` | 数学条件 | 形式化引入 | f = 2Ω is nonzero (equivalently Ω ≠ 0). |
| (2.13b) | `initial_position_constants` | 定义性 | 原文 | x_0 and y_0 are constants of integration determined by the particle's initial coordinates. |
| (2.14) | `coriolis_parameter_definition` | 定义性 | 原文 | The Coriolis parameter is defined by f = 2Ω. |
| (2.14) | `V_nonnegative_wlog` | 原文前提 | 原文 | The amplitude V may be chosen nonnegative without loss of generality. |
| (2.14) | `f_nonzero` | 数学条件 | 形式化引入 | f = 2Ω is nonzero (equivalently Ω ≠ 0). |
| (2.14) | `initial_position_constants` | 定义性 | 原文 | x_0 and y_0 are constants of integration determined by the particle's initial coordinates. |

## 降级与近似依赖节点(统一浏览)

| 公式 | Lean 定理 | 降级理由(显式声明的近似/离散化假设) |
|---|---|---|
| (3.19) | `incompressibility_definition_3_19` | 采用体积守恒近似 div_u = 0(即 (3.19) 本身,由 ||rho'|| << rho0 的 Boussinesq 量级论证支持)(boussinesq_volume_conservation_3_19) |
| (4.19) | `hydrostatic_boussinesq_definition_4_19` | T, L, H, U, W and P are characteristic scales, so time derivatives scale as 1/T, horizontal derivatives as 1/L and vertical derivatives as 1/H.(scale_estimates_for_derivatives_4_19); ||f_*|| is of order Omega, so ||f_* u|| has scale Omega U.(f_star_order_Omega_4_19); Terms much smaller than the retained leading-order vertical balance may be dropped in the asymptotic limit.(asymptotic_small_term_neglect_4_19) |
| (4.20) | `pure_hydrostatic_definition_4_20` | The density perturbation vanishes: \rho = 0 (absence of stratification, equivalently the limit \rho \rightarrow 0).(density_perturbation_zero_4_20) |
| (4.23) | `temporal_rossby_number_definition_4_23` | Horizontal velocity components have a common nonzero characteristic scale U > 0.(characteristic_velocity_scale_4_23); The local temporal acceleration scales as ||\partial u/\partial t|| \sim U/T.(temporal_evolution_scale_4_23); The Coriolis acceleration scales as ||f v|| \sim \Omega U, with ||f|| taken on the order of \Omega.(coriolis_acceleration_scale_4_23) |
| (4.24) | `rossby_number_definition_4_24` | With characteristic velocity U and horizontal length scale L, advective acceleration scales as U^2/L and Coriolis acceleration as Omega U.(characteristic_acceleration_scales_4_24); The characteristic advective time is T_adv ~ L/U.(advective_timescale_4_24) |
| (4.7a) | `eddy_viscosity_x_momentum_4_7a` | Horizontal eddy stresses use \mathcal{A}, while vertical eddy stresses use \nu_E.(anisotropic_two_eddy_viscosities_4_7a); \nu\partial u/\partial x - \langle u'u'\rangle = \mathcal{A}\,\partial u/\partial x, \quad \nu\partial u/\partial y - \langle u'v'\rangle = \mathcal{A}\,\partial u/\partial y, \quad \nu\partial u/\partial z - \langle u'w'\rangle = \nu_E\,\partial u/\partial z.(eddy_stress_gradient_closure_4_7a) |
| (4.7b) | `eddy_viscosity_y_momentum_4_7b` | The total molecular-plus-Reynolds y-momentum stresses are parameterized as \nu\partial\langle v\rangle/\partial x-\langle u'v'\rangle = A\partial\langle v\rangle/\partial x, \nu\partial\langle v\rangle/\partial y-\langle v'v'\rangle = A\partial\langle v\rangle/\partial y, and \nu\partial\langle v\rangle/\partial z-\langle v'w'\rangle = \nu_E\partial\langle v\rangle/\partial z.(stress_flux_gradient_closure_4_7b) |
| (4.7c) | `eddy_viscosity_z_momentum_4_7c` | Horizontal diffusion uses the eddy viscosity \mathcal{A}; vertical diffusion uses \nu_E.(anisotropic_eddy_viscosities_4_7c); \nu\partial_x\langle w\rangle-\langle u'w'\rangle \;\widehat{=}\; \mathcal{A}\partial_x\langle w\rangle, \quad \nu\partial_y\langle w\rangle-\langle v'w'\rangle \;\widehat{=}\; \mathcal{A}\partial_y\langle w\rangle, \quad \nu\partial_z\langle w\rangle-\langle w'w'\rangle \;\widehat{=}\; \nu_E\partial_z\langle w\rangle.(downgradient_stress_closure_4_7c); The buoyancy term is represented as -g\,\rho/\rho_0 with nonzero reference density \rho_0.(boussinesq_buoyancy_scaling_4_7c) |
| (4.8) | `density_budget_rhs_4_8` | Turbulent density fluxes are represented by a gradient closure: q_x = -A rho_x, q_y = -A rho_y, q_z = -kappa_E rho_z.(eddy_gradient_flux_closure_4_8) |
| (4.14) | `vertical_velocity_scale_4_14` | Horizontal velocity varies on scale $U$ over horizontal length $L$, so $||\partial u/\partial x||$ and $||\partial v/\partial y||$ are $O(U/L)$.(characteristic_horizontal_derivative_scaling_4_14); Vertical velocity varies on scale $W$ over depth $H$, so $||\partial w/\partial z||$ is $O(W/H)$.(characteristic_vertical_derivative_scaling_4_14) |
| (4.16) | `pressure_scale_from_geostrophy_4_16` | In the scaling estimate, the pressure-gradient acceleration P/(\rho_0 L) has the same scale as the rotation terms, namely \Omega U.(pressure_gradient_scales_as_coriolis_4_16) |
| (4.17) | `horizontal_momentum_consistency_4_17` | The horizontal Coriolis term -f v scales as Ω U.(coriolis_ordering_4_17); A and ν_E are smooth enough and vary on the horizontal and vertical scales L and H, so the divergence-form dissipation terms scale as A U/L^2 and ν_E U/H^2.(eddy_coefficient_scaling_4_17) |
| (4.21e) | `recapitulated_density_equation_4_21e` | Horizontal diffusivity A and vertical eddy diffusivity kappa_E parameterize the diffusive density flux divergence, possibly as constants or flow/grid-dependent functions.(eddy_diffusivity_parameterization_4_21e) |
| (4.27) | `richardson_number_definition_4_27` | The density anomaly changes by O(Delta rho) over the vertical scale H.(density_anomaly_vertical_scale_4_27); Horizontal gradients scale as ∂/∂x ~ 1/L and horizontal inertia scales as U^2/L.(horizontal_gradient_and_inertial_scales_4_27); Dimensionless ratios are estimated by comparing characteristic term magnitudes, disregarding order-unity coefficients.(scale_comparison_4_27) |
| (4.32) | `air_sea_pressure_continuity_4_32` | Surface-tension effects are neglected at the air-sea interface (equivalently, the surface-tension pressure jump is set to zero).(negligible_surface_tension_4_32); Normal viscous traction at the air-sea interface is negligible relative to pressure, so the ocean-side normal stress is represented by $p_{sea}$.(negligible_normal_viscous_traction_4_32) |
| (4.33) | `sea_surface_pressure_elevation_4_33` | Across 0 <= z <= eta, the hydrostatic density is approximated by the constant reference density rho=rho0.(reference_density_in_surface_layer_4_33); p_atm(z=eta) is approximated by p_atmatsealevel.(atmospheric_pressure_at_surface_equals_sea_level_value_4_33) |
| (4.34) | `surface_wind_stress_boundary_4_34` | Surface-slope contributions are neglected so that tangential stress components are represented by the vertical shear fluxes $\rho_0\nu_E\partial u/\partial z$ and $\rho_0\nu_E\partial v/\partial z$.(near_horizontal_interface_4_34) |
| (4.37) | `density_temperature_salinity_flux_relation_4_37` | \rho = -\alpha T + \beta S(linearized_equation_of_state_4_37) |
| (4.38) | `boundary_point_temperature_4_38` | Grid node m is placed exactly on the boundary.(node_placed_at_boundary_4_38) |
| (4.39) | `boundary_derivative_approximation_4_39` | Two grid nodes straddle the boundary x_b, with one slightly inside and the other slightly outside the domain.(straddling_nodes_4_39); The nodes are x_1 = x_b - \Delta x/2 and x_2 = x_b + \Delta x/2.(equidistant_half_grid_spacing_4_39); \tilde{T}_1 = T(x_1) and \tilde{T}_2 = T(x_2) for the local Taylor-expansion analysis.(nodal_values_sample_field_4_39); Terms of order O(\Delta x^4) in the divided difference are neglected after retaining the leading O(\Delta x^2) truncation term.(retain_second_order_error_4_39) |
| (4.40) | `boundary_flux_gradient_relation_4_40` | In the boundary gradient approximation, neglect the $O(\Delta x^2)$ term $(\Delta x^2/24)\,\partial^3T/\partial x^3||_{x_b}$.(second_order_truncation_4_40) |
| (4.41) | `boundary_half_point_average_4_41` | The two nodal values satisfy \tilde{T}_1 = T(x_b - \Delta x/2) and \tilde{T}_2 = T(x_b + \Delta x/2), up to the discretization interpretation of the tilde variables; in particular, x_b lies midway between the two nodes separated by \Delta x.(symmetric_half_cell_nodes_4_41); The symmetric average is retained through its second-order, O(\Delta x^2), curvature term and higher-order terms are dropped.(second_order_extrapolation_retains_through_curvature_4_41) |
| (4.42) | `boundary_heat_flux_balance_4_42` | x_1 = x_b - Delta x/2 and x_2 = x_b + Delta x/2(boundary_midway_between_nodes_4_42); Terms of order Delta x^2, namely (Delta x^2/24) partial^3 T/partial x^3 and (Delta x^2/8) partial^2 T/partial x^2, are omitted.(neglect_finite_difference_truncation_terms_4_42) |
| (4.43) | `solved_boundary_node_temperature_4_43` | \Delta x \neq 0(nonzero_grid_spacing_4_43) |
| (4.44) | `interior_derivative_approximation_4_44` | x_m is the ending grid node and lies exactly at the boundary.(ending_node_at_boundary_4_44); x_m - x_{m-1} = \Delta x with \Delta x > 0.(uniform_grid_spacing_4_44); The two-point difference approximates the derivative at x_m to first order, so the remaining O(\Delta x) error is suppressed in the \simeq notation.(first_order_truncation_4_44) |
| (4.45) | `fourth_order_derivative_stencil_4_45` | The sampled values satisfy T_{i+k} = T(x_i + k h) with uniform spacing h = Delta x for k = -2, -1, 0, 1, 2.(uniform_discrete_grid_4_45); Approximate dT/dx at x_i by a centered linear combination of the symmetric divided differences at distances h and 2h, chosen to be fourth order accurate.(centered_fourth_order_stencil_4_45) |
| (4.47) | `inertial_error_first_order_estimate_4_47` | The numerical scheme is consistent, so the error-equation source terms vanish as $\Delta t\to0$.(consistent_scheme_4_47); The velocity errors $\epsilon_u$ and $\epsilon_v$ have the same asymptotic order as, and respond proportionally to, the $O(\Delta t)$ source terms.(proportional_error_response_4_47) |
| (4.48) | `leading_error_ansatz_4_48` | The leading discretization error has the single power-law form a \Delta t^m, where a is an unknown coefficient and m may or may not be known.(leading_error_power_law_ansatz_4_48) |
| (4.49) | `two_step_error_differences_4_49` | The error ansatz uses the same coefficient a and order m for both time steps, so replacing \Delta t by 2\Delta t yields a(2\Delta t)^m.(same_error_constants_across_steps_4_49) |
| (4.51) | `discretization_error_estimate_4_51` | The same resolution-independent constants a and m govern the asymptotic error expansions at time steps Δt and 2Δt.(constant_error_coefficient_4_51); \tilde u_{2\Delta t}, \tilde u_{\Delta t}, and u are compared at the same physical time t rather than at the same time-step index.(same_moment_evaluation_4_51) |
| (4.52) | `richardson_extrapolated_solution_4_52` | epsilon_u = tilde u - u = a Delta t^m represents the leading discretization error.(leading_order_error_model_4_52); Higher-order error terms are discarded when estimating a and forming the corrected value.(drop_higher_order_terms_4_52) |
| (4.53) | `richardson_extrapolation_remainder_4_53` | \tilde u_{\Delta t}=u+a\Delta t^m+O(\Delta t^{m+1}) and \tilde u_{2\Delta t}=u+a(2\Delta t)^m+O(\Delta t^{m+1}).(asymptotic_error_expansion_with_remainder_4_53); After elimination of the leading a\Delta t^m term, the residual error is of order \Delta t^{m+1}.(richardson_order_gain_4_53) |
| (4.54) | `convergence_order_estimate_4_54` | A third numerical evaluation is available at time step 4 Delta t.(third_evaluation_at_4dt_4_54); The estimate is used in a regime where the leading power-law error dominates to sufficient accuracy.(asymptotic_resolution_regime_4_54) |
| (15.41) | `wind_impulse_approximation_15_41` | I = (1/(rho0*H)) ∫_event τ dt is the source's ≃ approximation(impulse_approximation_15_41) |
| (15.5) | `margules_relation_15_5` | (v1-v2)/Δz = -g/(ρ0 f) · (ρ2-ρ1)/Δx(explicit_finite_difference_15_5) |

<!-- AUTO:END -->
