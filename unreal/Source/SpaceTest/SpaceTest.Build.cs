using UnrealBuildTool;
public class SpaceTest : ModuleRules {
 public SpaceTest(ReadOnlyTargetRules Target) : base(Target) {
  PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
  PublicDependencyModuleNames.AddRange(new[] {"Core","CoreUObject","Engine","InputCore","Json","JsonUtilities","RenderCore","Slate","SlateCore"});
 }
}
